import {
  defineFacet,
  idOf,
  PI_WORKSPACE,
  Translations,
  type WorkspaceId,
  type ThingId,
} from "@earendil-works/pi-roam/v1";
import {
  appView,
  homePath,
  MenuBookIcon,
  thingPage,
  useAction,
  useMe,
  useThing,
  useThings,
  useWorkspace,
  type Access,
  type AppProps,
  type RouteShape,
} from "@earendil-works/pi-roam/v1/web";
import { homePart, type HomeTileProps, type PixelGlyph } from "@earendil-works/pi-roam/v1/web/home";
import { SignInForm } from "@earendil-works/pi-roam/v1/web/auth";
import { useEffect, useLayoutEffect, useState } from "react";
import { App, Book, flow, messages, type Connection, type Page, type Search } from "./contract.ts";
import { recipes } from "./plugin.ts";
import { Photos, Cover } from "./photos.tsx";
import { RecipeView } from "./recipe.tsx";
import { Illustration, Meta } from "./presentation.tsx";
import s from "./book.module.css";

export type Kitchen = Access<typeof Book.contract, "cook">;
const route: RouteShape<string> = {
  parse: (parts) =>
    !parts.length
      ? { value: "", inner: [] }
      : parts.length === 2 && parts[0] === "~recept" && parts[1] && /^[\w-]{1,100}$/.test(parts[1])
        ? { value: parts[1], inner: [] }
        : undefined,
  format: (id) => (id ? ["~recept", id] : []),
};
const pot: PixelGlyph = {
  columns: 7,
  cells: [
    [0, 2, "yellow"],
    [0, 4, "yellow"],
    [1, 3, "blue"],
    [2, 0, "coral"],
    [2, 1, "coral"],
    [2, 2, "coral"],
    [2, 3, "coral"],
    [2, 4, "coral"],
    [2, 5, "coral"],
    [2, 6, "coral"],
    [3, 1, "coral"],
    [3, 2, "yellow"],
    [3, 3, "coral"],
    [3, 4, "coral"],
    [3, 5, "coral"],
    [4, 2, "coral"],
    [4, 3, "coral"],
    [4, 4, "coral"],
  ],
};
function Tile({ onTile }: HomeTileProps) {
  const me = useMe();
  const owner = me?.kind === "person" && me.owner;
  useLayoutEffect(
    () => onTile(owner ? { title: "Receptenboek", glyph: pot, path: homePath([], App) } : null),
    [owner, onTile],
  );
  return null;
}
export default defineFacet((_host, self) => {
  self.contribute(Translations, messages.translations);
  thingPage(self, Book, { title: messages.message("title"), icon: MenuBookIcon, views: [] });
  appView(self, {
    id: App,
    title: messages.message("title"),
    icon: MenuBookIcon,
    component: Root,
    route,
  });
  homePart(self, { slot: "tile", part: recipes.id("tile"), component: Tile });
});
const info = ["info"] as const;
const empty = [] as const;
function Root({ route }: AppProps<string>) {
  const me = useMe();
  const root = useWorkspace(PI_WORKSPACE, info);
  return (
    <div className={s.app} lang="nl">
      {me?.kind === "person" && !me.owner ? (
        <p>Alleen de eigenaar van deze Pi kan het receptenboek openen.</p>
      ) : root.kind === "ready" ? (
        <Library pi={root.held.data.info.workspace} route={route} />
      ) : (
        <p>Receptenboek laden…</p>
      )}
    </div>
  );
}
type Navigation = Pick<AppProps<string>, "route">;
function Library({ pi, route }: Navigation & { pi: WorkspaceId }) {
  const rows = useThings(pi, { kind: Book });
  const id = rows.kind === "ready" ? rows.rows.map((r) => idOf(Book, r)).find(Boolean) : undefined;
  const hold = useThing(Book, pi, id, empty);
  if (rows.kind === "loading" || (id && hold.kind === "loading")) return <p>Boek openen…</p>;
  if (!id || hold.kind !== "ready" || !hold.held.can.cook)
    return <p>Geen toegang tot het receptenboek.</p>;
  return <Shelf thing={id} kitchen={hold.held.can.cook} route={route} />;
}
function Shelf({ kitchen, route, thing }: Navigation & { kitchen: Kitchen; thing: ThingId }) {
  const { pending, error, run, overlap } = useAction(kitchen);
  const [book, setBook] = useState<Connection>();
  const [settings, setSettings] = useState(false);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let live = true;
    void overlap(async (ctx) => {
      const data = await kitchen.status({}, ctx);
      if (live) setBook(data);
    });
    return () => {
      live = false;
    };
  }, [kitchen, overlap]);
  if (!book)
    return (
      <div className={s.center}>
        <p role="status">{error || "Boek openen…"}</p>
        {error && (
          <button onClick={() => void run(async (ctx) => setBook(await kitchen.status({}, ctx)))}>
            Opnieuw proberen
          </button>
        )}
      </div>
    );
  const { web, linked } = book;
  if (!linked || settings)
    return (
      <div className={s.center}>
        <section className={s.setup}>
          <Illustration />
          <div className={s.eyebrow}>Receptenboek</div>
          <h1>{linked ? "Je koppeling" : "Koppel je gezinsboek"}</h1>
          <p>
            {linked
              ? "Je boek is gekoppeld. Je kunt opnieuw inloggen of de koppeling op deze Pi verwijderen."
              : "Log zo nodig in met je passkey. Controleer op het scherm ‘Codex koppelen’ of Pi Roam toegang vraagt. Kies Koppelen en ga terug naar dit tabblad."}
          </p>
          <div className={s.stack}>
            <SignInForm
              flow={flow}
              name="Receptenboek"
              label={linked ? "Opnieuw koppelen" : "Koppelen"}
              forThing={{ thing, start: (_method, ctx) => kitchen.startSignIn({}, ctx) }}
              onDone={(attempt) =>
                void run(async (ctx) => {
                  setBook(await kitchen.finishSignIn({ attempt }, ctx));
                  setSettings(false);
                })
              }
            />
            {pending && <small role="status">Even geduld…</small>}
            {error && <p role="alert">{error}</p>}
            {linked ? (
              <a href={`${web}/#/instellingen/codex`} target="_blank" rel="noreferrer">
                Toegang beheren bij Receptenboek ↗
              </a>
            ) : (
              <small>
                Je passkey blijft bij Receptenboek. Pi Vault bewaart de koppeling versleuteld.
              </small>
            )}
          </div>
          {linked && (
            <div className={s.row}>
              <button disabled={pending} onClick={() => setSettings(false)}>
                Terug
              </button>
              <button
                disabled={pending}
                onClick={() =>
                  void run(async (ctx) => {
                    setBook(await kitchen.disconnect({}, ctx));
                    setSettings(false);
                    route.replace("");
                  })
                }
              >
                Ontkoppelen
              </button>
            </div>
          )}
        </section>
      </div>
    );
  return (
    <Photos kitchen={kitchen}>
      <div className={s.scroll} hidden={!!route.value}>
        <div className={s.wrap}>
          <header className={s.bar}>
            <strong>Receptenboek</strong>
            <div className={s.row}>
              <button onClick={() => setSettings(true)}>Koppeling</button>
              <a className={s.primary} href={`${web}/#/toevoegen`} target="_blank" rel="noreferrer">
                + Toevoegen ↗
              </a>
            </div>
          </header>
          <Catalogue kitchen={kitchen} open={(id) => route.go(id)} revision={revision} />
        </div>
      </div>
      {route.value && (
        <RecipeView
          key={route.value}
          kitchen={kitchen}
          id={route.value}
          web={web}
          back={() => route.replace("")}
          changed={() => setRevision((n) => n + 1)}
        />
      )}
    </Photos>
  );
}
const start: Search = {
  query: "",
  quick: false,
  favorite: false,
  never: false,
  sort: "recent",
  offset: 0,
};
function Catalogue({
  kitchen,
  open,
  revision,
}: {
  kitchen: Kitchen;
  open: (id: string) => void;
  revision: number;
}) {
  const [draft, setDraft] = useState("");
  const [filters, setFilters] = useState(start);
  const [page, setPage] = useState<Page>();
  const { overlap } = useAction(kitchen);
  const [failure, setFailure] = useState("");
  function update(patch: Partial<Search>) {
    setFilters({ ...filters, query: draft.trim(), offset: 0, ...patch });
  }
  useEffect(() => {
    let live = true;
    setPage(undefined);
    setFailure("");
    void overlap((ctx) => kitchen.search(filters, ctx)).then((result) => {
      if (!live) return;
      if (result.kind === "done") setPage(result.value);
      else setFailure(result.error);
    });
    return () => {
      live = false;
    };
  }, [filters, kitchen, overlap, revision]);
  function reset() {
    setDraft("");
    setFilters({ ...start });
  }
  return (
    <>
      <div className={s.hero}>
        <div>
          <h1>Wat eten we vandaag?</h1>
          <form
            className={s.search}
            role="search"
            onSubmit={(e) => {
              e.preventDefault();
              update({});
            }}
          >
            <input
              value={draft}
              type="search"
              maxLength={300}
              aria-label="Zoek recepten"
              placeholder="Bijvoorbeeld pasta met courgette"
              onChange={(e) => setDraft(e.target.value)}
            />
            <button className={s.primary}>Zoeken</button>
          </form>
        </div>
        <Illustration />
      </div>
      <div className={s.filters}>
        {(
          [
            ["quick", "Binnen 30 min"],
            ["favorite", "★ 4 of hoger"],
            ["never", "Nog niet gekookt"],
          ] as const
        ).map(([field, label]) => (
          <button
            key={field}
            aria-pressed={filters[field]}
            onClick={() => update({ [field]: !filters[field] })}
          >
            {label}
          </button>
        ))}
        {(filters.query || filters.quick || filters.favorite || filters.never) && (
          <button className={s.link} onClick={reset}>
            Wis alles
          </button>
        )}
        {!filters.query && (
          <select
            aria-label="Sorteren"
            value={filters.sort}
            onChange={(e) => update({ sort: e.target.value as Search["sort"] })}
          >
            <option value="recent">Nieuwste eerst</option>
            <option value="az">Titel A–Z</option>
            <option value="sterren">Beste beoordeling</option>
          </select>
        )}
      </div>
      {failure ? (
        <div>
          <p role="alert">{failure}</p>
          <button onClick={() => setFilters({ ...filters })}>Opnieuw proberen</button>
        </div>
      ) : !page ? (
        <p role="status">Recepten zoeken…</p>
      ) : (
        <>
          <div className={s.results} role="status">
            {page.totaal} {page.totaal === 1 ? "recept" : "recepten"}
            {filters.query && ` voor “${filters.query}”`}
            {page.begrepenAls.length > 0 && ` · ${page.begrepenAls.join(", ")}`}
          </div>
          {!page.resultaten.length && (
            <div>
              <h2>Geen recepten gevonden</h2>
              <button onClick={reset}>Alle recepten bekijken</button>
            </div>
          )}
          <div className={s.grid}>
            {page.resultaten.map((item) => (
              <button key={item.id} className={s.card} onClick={() => open(item.id)}>
                <Cover id={item.id} />
                <span className={s.eyebrow}>
                  {item.tags.slice(0, 2).join(" · ") || "Uit ons boek"}
                </span>
                <strong>{item.titel}</strong>
                {item.omschrijving && <span className={s.summary}>{item.omschrijving}</span>}
                <Meta item={item} />
              </button>
            ))}
          </div>
          <div className={s.pager}>
            {filters.offset > 0 && (
              <button
                onClick={() =>
                  update({ offset: Math.max(0, filters.offset - 18), query: filters.query })
                }
              >
                ← Vorige
              </button>
            )}
            {page.nextOffset !== null && (
              <button onClick={() => update({ offset: page.nextOffset!, query: filters.query })}>
                Volgende →
              </button>
            )}
          </div>
        </>
      )}
    </>
  );
}
