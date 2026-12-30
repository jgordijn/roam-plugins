import { readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import {
  BACKGROUND_CONTEXT,
  callerKeyOf,
  defineFacet,
  contribute,
  forbidden,
  obj,
  str,
  type Ctx,
  type PiRoamPrincipal,
} from "@earendil-works/pi-roam/v1";
import { OwnerAccess, ServerRuntime, thingServer } from "@earendil-works/pi-roam/v1/server";
import { Secrets } from "@earendil-works/pi-roam/v1/server/secrets";
import {
  CredentialFlows,
  CredentialSignIns,
  OAuthReturnReceiver,
  saveSignInCredential,
} from "@earendil-works/pi-roam/v1/server/auth";
import type { AttemptId } from "@earendil-works/pi-roam/v1/auth";
import { accessToken, signInFlow } from "./oauth.ts";
import { Book, messages, flow } from "./contract.ts";
import { client, parseConfig, problem } from "./client.ts";
import { recipes } from "./plugin.ts";

const empty = { owner: "", api: "", token: "" };
const account = recipes.thingValue(Book, "account", {
  version: 1,
  schema: obj({ owner: str(), api: str(), token: str() }),
  empty,
});
type Context = Ctx<PiRoamPrincipal>;
const changing = new Set<string>();

async function config() {
  const raw = await readFile(join(homedir(), ".config", "receptenboek", "roam.json"), "utf8").catch(
    () => {
      throw problem("config");
    },
  );
  return parseConfig(raw);
}
export default defineFacet((host) => {
  contribute(host, recipes.id("oauth"), (facet) => {
    const receiver = facet.registry(OAuthReturnReceiver);
    facet.contribute(CredentialFlows, [signInFlow(() => receiver.value, config)]);
  });
  thingServer(host, Book, {
    accepts: { 1: { methods: { connect: "refuse" } }, 2: {} },
    values: [account],
    implement: ({ thing, caller, self }) => {
      const runtime = self.registry(ServerRuntime);
      const row = account.at(self, thing);
      async function access(ctx: Context) {
        const saved = row.value.value;
        if (
          caller.kind !== "person" ||
          ctx.principal?.kind !== "person" ||
          caller.person !== ctx.principal.person ||
          (saved.owner && saved.owner !== caller.person) ||
          !(await ctx.get(OwnerAccess, { callerKey: callerKeyOf(caller) })).owner.value
        )
          throw forbidden("Receptenboek: owner required", { message: messages.message("denied") });
        const { web, api } = await config();
        return {
          owner: caller.person,
          web,
          api,
          saved,
          linked: !!saved.token && saved.api === api,
        };
      }
      async function change(ctx: Context, attempt?: AttemptId) {
        if (changing.has(thing)) throw problem("busy");
        changing.add(thing);
        try {
          const { web, api, owner } = await access(ctx);
          const vault = await ctx.get(Secrets, {});
          if (attempt === undefined) {
            await row.update(() => empty, ctx);
            await vault.keepOnly({ thing, tokens: [] }, ctx);
            return { web, linked: false };
          }
          const { token } = await saveSignInCredential(
            { person: owner, attempt, flow, thing, binding: "thing" },
            (credential) => {
              if (
                !credential ||
                typeof credential !== "object" ||
                !("serverUrl" in credential) ||
                credential.serverUrl !== `${api}/mcp`
              )
                throw problem("config");
              return { value: credential, metadata: null };
            },
            ctx,
          );
          try {
            await row.update(() => ({ owner, api, token }), ctx);
          } catch (error) {
            await vault.remove({ thing, token }, ctx);
            throw error;
          }
          await vault.keepOnly({ thing, tokens: [token] }, ctx);
          return { web, linked: true };
        } finally {
          changing.delete(thing);
        }
      }
      async function use<T>(ctx: Context, work: (book: ReturnType<typeof client>) => Promise<T>) {
        const { api, saved, linked } = await access(ctx);
        if (!linked) throw problem("key");
        // A tab closing must not interrupt saving a rotated refresh token.
        const key = await runtime.value.host.root(
          (root) => accessToken(api, thing, saved.token, root),
          BACKGROUND_CONTEXT,
        );
        ctx.abortSignal?.throwIfAborted();
        if (row.value.value.token !== saved.token) throw problem("key");
        return work(client(api, key));
      }
      return {
        async status(_, ctx) {
          const { web, linked } = await access(ctx);
          return { web, linked };
        },
        async startSignIn(_, ctx) {
          const { owner } = await access(ctx);
          const { admittedOrigin } = ctx;
          if (!admittedOrigin) throw problem("config");
          return (await ctx.get(CredentialSignIns, { person: owner })).start(
            { flow, method: "oauth", thing, browserOrigin: admittedOrigin },
            ctx,
          );
        },
        finishSignIn: ({ attempt }, ctx) => change(ctx, attempt),
        disconnect: (_, ctx) => change(ctx),
        search: (input, ctx) => use(ctx, (b) => b.search(input)),
        read: ({ id }, ctx) => use(ctx, (b) => b.read(id)),
        photo: (source, ctx) => use(ctx, (b) => b.photo(source)),
        log: async (input, ctx) => {
          await use(ctx, (b) => b.log(input));
          return null;
        },
      };
    },
  });
});
