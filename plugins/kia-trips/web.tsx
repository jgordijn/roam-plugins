import {
  defineFacet,
  idOf,
  PI_WORKSPACE,
  Translations,
  type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import {
  FolderIcon,
  thingPage,
  useAction,
  useThing,
  useThings,
  useWorkspace,
} from "@earendil-works/pi-roam/v1/web";
import { CodingRailSections } from "@earendil-works/pi-roam/v1/web/coding";
import { useEffect, useState, useCallback } from "react";
import {
  Trips,
  messages,
  type Result,
  type Save,
  type Trip,
} from "./contract.ts";
import { kia } from "./plugin.ts";
import styles from "./trips.module.css";

export default defineFacet((_host, self) => {
  thingPage(self, Trips, {
    title: messages.message("title"),
    icon: FolderIcon,
    views: [],
  });
  self.contribute(Translations, messages.translations);
  self.contribute(CodingRailSections, [
    { slot: "body", part: kia.id("queue"), order: 20, component: Section },
  ]);
});
const info = ["info"] as const;
const empty = [] as const;
function Section() {
  const hold = useWorkspace(PI_WORKSPACE, info);
  return hold.kind === "ready" && hold.held.data.info.present ? (
    <Queue pi={hold.held.data.info.workspace} />
  ) : null;
}
function Queue({ pi }: { pi: WorkspaceId }) {
  const rows = useThings(pi, { kind: Trips });
  const id =
    rows.kind === "ready"
      ? rows.rows.map((row) => idOf(Trips, row)).find((x) => x !== undefined)
      : undefined;
  const hold = useThing(Trips, pi, id, empty);
  const held = hold.kind === "ready" ? hold.held : undefined;
  const review = held?.can.review;
  const { run, pending, error } = useAction(held);
  const [open, setOpen] = useState(false);
  const [result, setResult] = useState<Result>();
  const [position, setPosition] = useState(0);
  const refresh = useCallback(() => {
    if (review)
      run(async (ctx) => {
        setResult(await review.list({}, ctx));
        setPosition(0);
      });
  }, [run, review]);
  useEffect(() => {
    refresh();
  }, [refresh]);
  useEffect(() => {
    if (open) return;
    const timer = setInterval(refresh, 120000);
    return () => clearInterval(timer);
  }, [refresh, open]);
  if (!review) return null;
  const trips = result?.trips;
  const trip = trips?.[position];
  function save(input: Save) {
    if (!review) return;
    run(async (ctx) => {
      const next = await review.save(input, ctx);
      setResult(next);
      setPosition(Math.max(0, Math.min(position, next.trips.length - 1)));
    });
  }
  return (
    <div className={styles.queue}>
      <button
        type="button"
        className={styles.heading}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <span>{open ? "▾" : "▸"} Kia EV6</span>
        <strong>{error ? "!" : (trips?.length ?? "…")}</strong>
      </button>
      {open && (
        <div className={styles.body}>
          {result && !error && <Month month={result.month} />}
          <div className={styles.line}>
            <span>
              {pending
                ? "Bijwerken…"
                : trips?.length === 0
                  ? "Alles ingedeeld"
                  : trips
                    ? `${position + 1} van ${trips.length} open`
                    : "Ritten niet beschikbaar"}
            </span>
            <button type="button" disabled={pending} onClick={refresh}>
              Vernieuwen
            </button>
          </div>
          {(error || result?.error) && (
            <p role="alert">
              {error
                ? "Synchronisatie mislukt. Probeer opnieuw."
                : result?.error}
            </p>
          )}
          {trip && (
            <Card
              key={JSON.stringify(trip)}
              trip={trip}
              busy={pending || !!error}
              save={save}
            />
          )}
          {trips && trips.length > 1 && (
            <div className={styles.line}>
              <button
                type="button"
                disabled={pending || position === 0}
                onClick={() => setPosition(position - 1)}
              >
                Vorige
              </button>
              <button
                type="button"
                disabled={pending || position === trips.length - 1}
                onClick={() => setPosition(position + 1)}
              >
                Volgende
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
const km = new Intl.NumberFormat("nl-NL", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});
const period = new Intl.DateTimeFormat("nl-NL", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});
function Month({ month }: { month: Result["month"] }) {
  const parts = [
    { label: "Privé", value: month.private, color: "#26b39e" },
    { label: "Zakelijk", value: month.business, color: "#7699f6" },
    { label: "Nog in te delen", value: month.unknown, color: "#db9a37" },
  ].filter((part, i) => i < 2 || part.value > 0);
  return (
    <section className={styles.month} aria-label="Kilometers deze maand">
      <div className={styles.line}>
        <b>{period.format(new Date(month.period + "-01T00:00:00Z"))}</b>
        <b>{km.format(month.total)} km</b>
      </div>
      <div className={styles.bar} aria-hidden="true">
        {parts.map((p) => (
          <span
            key={p.label}
            style={{ flex: p.value, backgroundColor: p.color }}
          />
        ))}
      </div>
      {parts.map((p) => (
        <div key={p.label} className={styles.line}>
          <span>
            <i className={styles.dot} style={{ backgroundColor: p.color }} />
            {p.label}
          </span>
          <span>{km.format(p.value)} km</span>
        </div>
      ))}
    </section>
  );
}
function Card({
  trip,
  busy,
  save,
}: {
  trip: Trip;
  busy: boolean;
  save: (s: Save) => void;
}) {
  const [description, note] = useState(trip.description);
  const [start, from] = useState(trip.start);
  const [end, to] = useState(trip.end);
  const submit = (category: string) =>
    save({ before: trip, category, start, end, description });
  return (
    <>
      <b>
        {trip.time.slice(0, 16).replace("T", " · ")} · {trip.km.toFixed(1)} km
      </b>
      {trip.category && (
        <span>Nu: {trip.category === "business" ? "zakelijk" : "privé"}</span>
      )}
      {trip.allocated ? (
        <span>Gesplitste rit — controleer via de CLI.</span>
      ) : (
        <>
          <input
            aria-label="Van"
            placeholder="Van"
            maxLength={500}
            disabled={busy}
            value={start}
            onChange={(e) => from(e.target.value)}
          />
          <input
            aria-label="Naar"
            placeholder="Naar"
            maxLength={500}
            disabled={busy}
            value={end}
            onChange={(e) => to(e.target.value)}
          />
          <input
            aria-label="Omschrijving"
            placeholder="Verplicht bij zakelijk"
            maxLength={500}
            disabled={busy}
            value={description}
            onChange={(e) => note(e.target.value)}
          />
          <div className={styles.choices}>
            <button
              type="button"
              disabled={busy}
              onClick={() => submit("private")}
            >
              Privé
            </button>
            <button
              type="button"
              disabled={busy || !description.trim()}
              onClick={() => submit("business")}
            >
              Zakelijk
            </button>
          </div>
        </>
      )}
    </>
  );
}
