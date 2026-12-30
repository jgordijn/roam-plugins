import { Manager } from "./manager.tsx";
import { useState, useRef } from "react";
import { Button, Stack, Text } from "@earendil-works/elanor-react";
import {
  toolCard,
  type CardCall,
} from "@earendil-works/pi-roam/v1/web/transcript";
import {
  agentTool,
  type IdOf,
  defineFacet,
  Translations,
} from "@earendil-works/pi-roam/v1";
import {
  LockIcon,
  ErrorLine,
  type ThingViewProps,
  thingPage,
  useAction,
  useThing,
} from "@earendil-works/pi-roam/v1/web";
import { LOCAL_TEST, WAITING, Request, View, messages } from "./contract.ts";

export default defineFacet((_host, self) => {
  thingPage(self, Request, {
    title: messages.message("title"),
    icon: LockIcon,
    settings: { component: Manager, read: ["info"] },
    views: [
      {
        id: View,
        title: messages.message("title"),
        area: "main",
        component: Screen,
        read: ["info"],
      },
    ],
  });
  toolCard(self, agentTool(Request.name, "inline"), {
    describe: () => ({ kind: "tool", verb: messages.message("title") }),
    hasResult: (call) => call.status === "done",
    standalone: true,
    item: Inline,
    result: Inline,
    callDetail: Inline,
  });
  self.contribute(Translations, messages.translations);
});
function Inline({ call }: { call: CardCall }) {
  const id = call.args.kind === "object" ? call.args.value.request : undefined;
  if (call.status !== "done" || typeof id !== "string") return null;
  return (
    <InlineRequest
      key={id}
      session={call.session}
      request={id as IdOf<typeof Request>}
    />
  );
}
function InlineRequest({
  session,
  request,
}: {
  session: CardCall["session"];
  request: IdOf<typeof Request>;
}) {
  const hold = useThing(Request, session, request, ["info"] as const);
  if (hold.kind !== "ready")
    return (
      <Text>{hold.kind === "loading" ? "…" : "Aanvraag niet beschikbaar"}</Text>
    );
  return <Screen held={hold.held} />;
}
function Screen({
  held,
}: Pick<ThingViewProps<typeof Request, ["info"]>, "held">) {
  const {
    target: { url, username },
    saved,
    status,
  } = held.data.info;
  const use = held.can.use;
  const action = useAction(held);
  const field = useRef<HTMLInputElement>(null);
  const remember = useRef<HTMLInputElement>(null);
  const [editing, setEditing] = useState(false);
  const local = url === LOCAL_TEST;
  if (action.pending) return <Text>🔒 Bezig…</Text>;
  if (status !== WAITING && !editing)
    return (
      <Stack gap="small">
        <Text>
          🔒 {status} · {saved ? "Opgeslagen in Pi Vault" : "Niet opgeslagen"}
        </Text>
        {use && (
          <Button onClick={() => setEditing(true)}>
            {saved ? "Beheren" : "Opnieuw openen"}
          </Button>
        )}
        <ErrorLine text={action.error} />
      </Stack>
    );
  function clear() {
    setEditing(false);
    if (field.current) field.current.value = "";
    if (remember.current) remember.current.checked = false;
  }
  return (
    <div
      style={{
        maxWidth: 550,
        margin: "2rem auto",
        padding: 20,
        overflowWrap: "anywhere",
      }}
    >
      <Stack gap="small">
        <h2>Beveiligde invoer</h2>
        {local ? (
          <Text>
            Lokale kluistest · Geen netwerkverzoek. Gebruik een fictief
            wachtwoord.
          </Text>
        ) : (
          <>
            {" "}
            <Text>
              Controleer de bestemming. Deze server ontvangt je geheim. Pi deelt
              alleen de status met de agent.
            </Text>
            <strong dir="ltr">GET {url}</strong>
            <Text>
              {username ? "HTTP Basic · " + username : "Bearer-token"} · geen
              redirects
            </Text>
          </>
        )}
        <Text>
          Bij versturen krijgt deze chat alleen de uitslag en de opslagstatus.
        </Text>
        <Text>
          Status: {status}
          {saved ? " · Opgeslagen in Pi Vault" : ""}
        </Text>
        {use && !action.pending && (
          <>
            {!saved && (
              <>
                <label>
                  {username ? "Wachtwoord" : "Token"}
                  <input
                    ref={field}
                    type="password"
                    autoComplete="off"
                    maxLength={4096}
                    style={{
                      display: "block",
                      width: "100%",
                      padding: 10,
                      boxSizing: "border-box",
                      marginBlock: 8,
                    }}
                  />
                </label>
                <label>
                  <input
                    defaultChecked={local}
                    ref={remember}
                    type="checkbox"
                  />{" "}
                  Bewaar in Pi Vault
                  {local ? "" : "bij HTTP 2xx"}
                </label>
              </>
            )}
            <Button
              onClick={() => {
                const value = field.current?.value ?? "";
                if (!saved && !value) {
                  field.current?.focus();
                  return;
                }
                const save = !!remember.current?.checked;
                clear();
                action.run((ctx) =>
                  use.approve({ value, save, reuse: saved }, ctx),
                );
              }}
            >
              {local
                ? saved
                  ? "Controleer kluis"
                  : "Test uitvoeren"
                : saved
                  ? "Opgeslagen geheim opnieuw versturen"
                  : "Nu versturen"}
            </Button>
            {saved && (
              <Button
                onClick={() => {
                  if (!window.confirm("Dit geheim verwijderen uit Pi Vault?"))
                    return;
                  clear();
                  action.run((ctx) => use.forget(ctx));
                }}
              >
                Verwijder uit Pi Vault
              </Button>
            )}
            <Button
              onClick={() => {
                clear();
                action.run((ctx) => use.cancel(ctx));
              }}
            >
              Annuleren
            </Button>
          </>
        )}
        {action.pending && <Text>Bezig…</Text>}
        <ErrorLine text={action.error} />
      </Stack>
    </div>
  );
}
