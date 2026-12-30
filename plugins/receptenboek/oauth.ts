import {
  isLoopback,
  type JsonValue,
  type Ctx,
  type PiRoamPrincipal,
  type ThingId,
} from "@earendil-works/pi-roam/v1";
import {
  completeMcpSignIn,
  createMcpAuthProvider,
  startMcpSignIn,
  type McpOAuthState,
  type McpOAuthServerStore,
} from "@earendil-works/pi-roam/v1/server";
import {
  OAUTH_CALLBACK_PATH,
  type CredentialFlow,
  type OAuthReturnHandler,
} from "@earendil-works/pi-roam/v1/server/auth";
import { Secrets, withSecret } from "@earendil-works/pi-roam/v1/server/secrets";
import { flow, messages } from "./contract.ts";
import { problem } from "./client.ts";

// The book serves both OAuth and MCP. Discovery must never move a token exchange
// to a different origin, even via an HTTP redirect.
function options(api: string) {
  return {
    serverUrl: `${api}/mcp`,
    clientName: "Pi Roam",
    fetch: async (url: string | URL, init?: RequestInit) => {
      if (new URL(url).origin !== api) throw problem("config");
      return fetch(url, { ...init, redirect: "error" });
    },
  };
}

export function signInFlow(
  receiver: () => OAuthReturnHandler | undefined,
  config: () => Promise<{ api: string }>,
): CredentialFlow {
  return {
    flow,
    failures: "own",
    methods: [{ method: "oauth", label: messages.message("signIn"), browser: true }],
    async run(interaction, { thing, browserOrigin }) {
      const returns = receiver();
      if (!thing || !returns || !browserOrigin)
        throw new Error("Open Receptenboek vanuit Pi Roam om te koppelen.");
      const callback = new URL(OAUTH_CALLBACK_PATH, browserOrigin);
      if (callback.protocol !== "https:" && !isLoopback(callback))
        throw new Error("Open Pi Roam via HTTPS of localhost.");
      const { api } = await config().catch(() => {
        throw new Error("Controleer de configuratie van Receptenboek op de Pi-server.");
      });
      let state: McpOAuthState | undefined;
      const store: McpOAuthServerStore = {
        load: () => structuredClone(state),
        save: (next) => {
          state = structuredClone(next);
        },
        withRefreshLock: (task) => task(),
      };
      const settings = { scope: "recepten" };
      const opts = {
        ...options(api),
        store,
        settings,
        signal: interaction.signal,
        redirectUrl: callback.href,
      };
      // Only fixed messages may reach Auth's form, never a provider response.
      const authorization = await startMcpSignIn(opts).catch(() => {
        throw new Error("Kan de aanmelding bij Receptenboek niet starten. Probeer het opnieuw.");
      });
      if (
        authorization.kind !== "redirect" ||
        new URL(authorization.authorizationUrl).origin !== api ||
        authorization.redirectUrl !== callback.href
      )
        throw new Error("Onverwacht aanmeldadres van Receptenboek.");
      const waiting = returns.expect(authorization, interaction.signal);
      try {
        interaction.notify({ type: "auth_url", url: authorization.authorizationUrl });
        const response = await waiting.response;
        if (!response) throw new Error("Geen toestemming ontvangen. Je boek is niet gekoppeld.");
        if (response.iss !== api) throw new Error("De aanmelding kwam niet van dit receptenboek.");
        await completeMcpSignIn({ ...opts, authorization, response }).catch(() => {
          throw new Error("De aanmelding is niet gelukt. Probeer het opnieuw.");
        });
      } finally {
        waiting.close();
      }
      const saved = await store.load();
      if (!saved?.tokens?.access_token || !saved.tokens.refresh_token)
        throw new Error("Receptenboek gaf geen blijvende toegang. Probeer het opnieuw.");
      delete saved.codeVerifier;
      delete saved.oauthState;
      return saved as unknown as JsonValue;
    },
  };
}

// A refresh token is single-use. All callers, including other tabs and newly
// opened books, reload the secret inside the same lock before rotating it.
let turn = Promise.resolve();
function withRefreshLock<T>(task: () => Promise<T>) {
  const run = turn.then(task);
  turn = run.then(
    () => {},
    () => {},
  );
  return run;
}
export async function accessToken(
  api: string,
  thing: ThingId,
  token: string,
  ctx: Ctx<PiRoamPrincipal>,
) {
  const vault = await ctx.get(Secrets, {});
  const request = { thing, token };
  const opts = options(api);
  const store: McpOAuthServerStore = {
    withRefreshLock,
    load: () =>
      withSecret(
        vault,
        request,
        (bytes) => {
          const raw = new TextDecoder().decode(bytes);
          // v1 stored only the API key. Keep it usable until explicitly replaced.
          if (raw.startsWith("rbt_"))
            return {
              serverUrl: opts.serverUrl,
              tokens: { access_token: raw, token_type: "Bearer" },
            };
          const state = JSON.parse(raw) as McpOAuthState;
          if (state.serverUrl !== opts.serverUrl) throw problem("key");
          return state;
        },
        ctx,
      ),
    async save(state) {
      const value = new TextEncoder().encode(JSON.stringify(state));
      try {
        await vault.replace({ ...request, value }, ctx);
      } finally {
        value.fill(0);
      }
    },
  };
  const provider = createMcpAuthProvider({
    ...opts,
    store,
    settings: () => ({ scope: "recepten" }),
    onChallenge: () => {},
  });
  const key = await provider.token();
  if (!key) throw problem("key");
  return key;
}
