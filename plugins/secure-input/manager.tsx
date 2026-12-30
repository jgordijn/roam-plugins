import { useEffect, useRef, useState } from "react";
import styles from "./manager.module.css";
import { IconButton, Button, Stack, Text } from "@earendil-works/elanor-react";
import {
  ErrorLine,
  VisibilityIcon,
  VisibilityOffIcon,
  useAction,
  type ThingSettingsProps,
} from "@earendil-works/pi-roam/v1/web";
import { Request, LOCAL_TEST } from "./contract.ts";

type Props = ThingSettingsProps<typeof Request, readonly ["info"]>;
export function Manager({ thing, held, readOnly }: Props) {
  const { target, saved, status } = held.data.info;
  return (
    <Stack gap="small">
      <div className={styles.row}>
        <strong>{target.username ? "Wachtwoord" : "Bearer-token"}</strong>
        <span className={styles.meta}>
          {saved ? "Opgeslagen in Pi Vault" : "Niet opgeslagen"}
        </span>
      </div>
      {target.url !== LOCAL_TEST && (
        <div className={styles.meta}>
          {target.username && target.username + " · "}
          {target.url}
        </div>
      )}
      {!["Lokale test voltooid", "Kluis gecontroleerd"].includes(status) && (
        <span className={styles.meta}>{status}</span>
      )}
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
        setMessage("Gekopieerd naar klembord.");
      } catch {
        setMessage(
          "Geen klembordtoegang. Gebruik het oogje en kopieer handmatig.",
        );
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
      {mode === "idle" ? (
        <div className={styles.row}>
          <div className={styles.field}>
            <input
              aria-label="Opgeslagen geheim"
              ref={display}
              placeholder="••••••••••••"
              readOnly
              type="text"
              autoComplete="off"
              spellCheck={false}
              className={styles.value}
            />
            <IconButton
              hierarchy="tertiary"
              disabled={action.pending}
              aria-label={visible ? "Verbergen" : "15 seconden tonen"}
              title={visible ? "Verbergen" : "15 seconden tonen"}
              onClick={() => (visible ? hide() : read(false))}
            >
              {visible ? <VisibilityOffIcon /> : <VisibilityIcon />}
            </IconButton>
            <IconButton
              hierarchy="tertiary"
              disabled={action.pending}
              aria-label="Kopiëren"
              title="Kopiëren"
              onClick={() => read(true)}
            >
              <svg
                aria-hidden="true"
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinejoin="round"
              >
                <rect x="8" y="8" width="13" height="13" rx="2" />
                <path d="M15 5V4a1 1 0 0 0-1-1H5a2 2 0 0 0-2 2v9a1 1 0 0 0 1 1h1" />
              </svg>
            </IconButton>
          </div>
          <div className={styles.actions}>
            <Button
              hierarchy="secondary"
              disabled={action.pending}
              onClick={() => edit("change")}
            >
              Wijzigen
            </Button>
            <Button
              hierarchy="tertiary"
              semantic="negative"
              disabled={action.pending}
              onClick={() => edit("delete")}
            >
              Verwijderen
            </Button>
          </div>
        </div>
      ) : mode === "change" ? (
        <>
          <span className={styles.meta}>
            Alleen de waarde in Pi Vault verandert.
          </span>
          <div className={styles.row}>
            <div className={styles.field}>
              <input
                className={styles.value}
                placeholder="Nieuw geheim"
                aria-label="Nieuw geheim"
                autoComplete="new-password"
                type="password"
                maxLength={4096}
                ref={replacement}
              />
            </div>
            <div className={styles.actions}>
              <Button
                pending={action.pending}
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
              <Button
                disabled={action.pending}
                hierarchy="tertiary"
                onClick={() => edit("idle")}
              >
                Annuleren
              </Button>
            </div>
          </div>
        </>
      ) : (
        <>
          <div className={styles.row}>
            <Text>Uit Pi Vault verwijderen?</Text>
            <div className={styles.actions}>
              <Button
                semantic="negative"
                pending={action.pending}
                onClick={() => action.run((ctx) => use.forget(ctx))}
              >
                Definitief verwijderen
              </Button>
              <Button
                disabled={action.pending}
                hierarchy="tertiary"
                onClick={() => edit("idle")}
              >
                Annuleren
              </Button>
            </div>
          </div>
        </>
      )}
      {message && (
        <span role="status" className={styles.meta}>
          {message}
        </span>
      )}
      <ErrorLine text={action.error} />
    </Stack>
  );
}
