import { useEffect, useRef, useState } from "react";
import { Button, Stack, Text } from "@earendil-works/elanor-react";
import {
  ErrorLine,
  useAction,
  type ThingSettingsProps,
} from "@earendil-works/pi-roam/v1/web";
import { Request, LOCAL_TEST } from "./contract.ts";

type Props = ThingSettingsProps<typeof Request, readonly ["info"]>;
export function Manager({ thing, held, readOnly }: Props) {
  const { target, saved, status } = held.data.info;
  return (
    <Stack gap="small">
      <strong>
        {target.url === LOCAL_TEST ? "Lokale kluistest" : target.url}
      </strong>
      <Text>
        {target.username || "Bearer-token"} ·{" "}
        {saved ? "Opgeslagen in Pi Vault" : "Niet opgeslagen"}
      </Text>
      <Text>{status}</Text>
      <Text>
        Gebruik de titel om de vermelding te hernoemen. De naam is openbaar voor
        lezers.
      </Text>
      {saved && !readOnly && held.can.manage && held.can.use && (
        <Controls key={thing} held={held} />
      )}
    </Stack>
  );
}
function Controls({ held }: Pick<Props, "held">) {
  const manage = held.can.manage!;
  const use = held.can.use!;
  const action = useAction(held);
  const [mode, setMode] = useState<"idle" | "change" | "delete">("idle");
  const [message, setMessage] = useState("");
  const [visible, setVisible] = useState(false);
  const display = useRef<HTMLInputElement>(null);
  const replacement = useRef<HTMLInputElement>(null);
  const generation = useRef(0);
  const timer = useRef<number | undefined>(undefined);
  function hide() {
    generation.current++;
    window.clearTimeout(timer.current);
    if (display.current) display.current.value = "";
    setVisible(false);
  }
  useEffect(() => {
    window.addEventListener("blur", hide);
    document.addEventListener("visibilitychange", hide);
    return () => {
      generation.current++;
      window.clearTimeout(timer.current);
      window.removeEventListener("blur", hide);
      document.removeEventListener("visibilitychange", hide);
    };
  }, []);
  async function read(copy: boolean) {
    hide();
    setMessage("");
    const id = generation.current;
    const result = await action.run((ctx) => manage.reveal({}, ctx));
    if (result.kind !== "done" || generation.current !== id || document.hidden)
      return;
    if (copy) {
      try {
        await navigator.clipboard.writeText(result.value);
        setMessage("Gekopieerd. Het geheim staat nu op je klembord.");
      } catch {
        setMessage("Geen klembordtoegang. Kies Tonen en kopieer handmatig.");
      }
    } else if (display.current) {
      display.current.value = result.value;
      setVisible(true);
      timer.current = window.setTimeout(hide, 15000);
    }
  }
  function edit(next: typeof mode) {
    hide();
    setMessage("");
    setMode(next);
  }
  return (
    <Stack gap="small">
      <input
        aria-label="Opgeslagen geheim"
        ref={display}
        hidden={!visible}
        readOnly
        type="text"
        autoComplete="off"
        spellCheck={false}
        style={{ width: "100%", fontFamily: "monospace" }}
      />
      {action.pending ? (
        <Text>Bezig…</Text>
      ) : mode === "idle" ? (
        <>
          <Button onClick={() => (visible ? hide() : read(false))}>
            {visible ? "Verbergen" : "👁 Tonen · 15 sec"}
          </Button>
          <Button onClick={() => read(true)}>Kopiëren</Button>
          <Button onClick={() => edit("change")}>Wijzigen</Button>
          <Button onClick={() => edit("delete")}>Verwijderen</Button>
        </>
      ) : mode === "change" ? (
        <>
          <Text>
            Vervangt alleen de opgeslagen waarde. Wijzigt niets bij de externe
            dienst.
          </Text>
          <input
            aria-label="Nieuw geheim"
            autoComplete="new-password"
            type="password"
            maxLength={4096}
            ref={replacement}
          />
          <Button
            onClick={async () => {
              const value = replacement.current?.value;
              if (!value) {
                replacement.current?.focus();
                return;
              }
              replacement.current!.value = "";
              const result = await action.run((ctx) =>
                manage.replaceSecret({ value }, ctx),
              );
              if (result.kind === "done") {
                edit("idle");
                setMessage("Opgeslagen in Pi Vault.");
              }
            }}
          >
            Opslaan
          </Button>
          <Button onClick={() => edit("idle")}>Annuleren</Button>
        </>
      ) : (
        <>
          <Text>Dit geheim uit Pi Vault verwijderen?</Text>
          <Button onClick={() => action.run((ctx) => use.forget(ctx))}>
            Definitief verwijderen
          </Button>
          <Button onClick={() => edit("idle")}>Annuleren</Button>
        </>
      )}
      {message && <Text>{message}</Text>}
      <ErrorLine text={action.error} />
    </Stack>
  );
}
