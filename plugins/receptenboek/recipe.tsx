import { useAction } from "@earendil-works/pi-roam/v1/web";
import { useEffect, useState } from "react";
import type { Kitchen } from "./web.tsx";
import type { Recipe } from "./contract.ts";
import { Picture } from "./photos.tsx";
import { Meta } from "./presentation.tsx";
import { ingredient } from "./scale.ts";
import s from "./book.module.css";

type Props = { kitchen: Kitchen; id: string; web: string; back: () => void; changed: () => void };
export function RecipeView({ kitchen, id, web, back, changed }: Props) {
  const [recipe, setRecipe] = useState<Recipe>();
  const [refresh, setRefresh] = useState(0);
  const { overlap, error, pending } = useAction(kitchen);
  const link = `${web}/#/recept/${id}`;
  useEffect(() => {
    let live = true;
    void overlap(async (ctx) => {
      const data = await kitchen.read({ id }, ctx);
      if (live) setRecipe(data);
    });
    return () => {
      live = false;
    };
  }, [id, overlap, kitchen, refresh]);
  return (
    <div className={s.scroll}>
      <article className={s.wrap}>
        <header className={s.bar}>
          <button onClick={back}>← Recepten</button>
          <a href={link + "/bewerken"} target="_blank" rel="noreferrer">
            Bewerken ↗
          </a>
        </header>
        {error && (
          <div>
            <p role="alert">{error}</p>
            <button onClick={() => setRefresh((n) => n + 1)}>Opnieuw laden</button>
          </div>
        )}
        {!recipe && pending && <p role="status">Recept openen…</p>}
        {recipe && (
          <>
            <div className={s.hero}>
              <div>
                <div className={s.eyebrow}>{recipe.tags.join(" · ")}</div>
                <h1>{recipe.titel}</h1>
                <Meta item={recipe} />
                {recipe.omschrijving && <p>{recipe.omschrijving}</p>}
                {recipe.onduidelijk && (
                  <p role="alert">Controleer het recept: {recipe.onduidelijk}</p>
                )}
              </div>
              {recipe.fotos.length > 0 && <Gallery photos={recipe.fotos} />}
            </div>
            <Instructions recipe={recipe} shoppingUrl={`${link}/boodschappen`} />
            <section className={s.history}>
              <div>
                <h2>Kookboeknotities</h2>
                {!recipe.kookbeurten.length && !recipe.reacties.length && (
                  <p>Nog geen notities bij dit recept.</p>
                )}
                {recipe.kookbeurten.map((log, i) => (
                  <div key={i} className={s.entry}>
                    <strong>
                      {log.door} · {new Date(log.datum).toLocaleDateString("nl-NL")} · {log.sterren}{" "}
                      ★
                    </strong>
                    {log.notities && <p>{log.notities}</p>}
                    {log.aanpassingen && <p className={s.herb}>Aanpassing: {log.aanpassingen}</p>}
                  </div>
                ))}
                {recipe.reacties.map((r, i) => (
                  <div className={s.entry} key={i}>
                    <strong>
                      {r.door} · {new Date(r.datum).toLocaleDateString("nl-NL")}
                    </strong>
                    <p>{r.tekst}</p>
                  </div>
                ))}
              </div>
              <CookLog
                kitchen={kitchen}
                id={id}
                changed={() => {
                  changed();
                  setRefresh((n) => n + 1);
                }}
              />
            </section>
            <a href={link} target="_blank" rel="noreferrer">
              Open het volledige recept ↗
            </a>
          </>
        )}
      </article>
    </div>
  );
}
function Gallery({ photos }: { photos: Recipe["fotos"] }) {
  const [index, setIndex] = useState(() =>
    Math.max(
      0,
      photos.findIndex((f) => f.soort === "gerecht"),
    ),
  );
  const photo = photos[index] ?? photos[0];
  return (
    photo && (
      <div className={s.photo}>
        <Picture
          key={photo.url}
          url={photo.url}
          alt={photo.soort === "kaartje" ? "Receptkaartje" : "Het gerecht"}
        />
        {photos.length > 1 && (
          <div className={s.row}>
            <button
              aria-label="Vorige foto"
              onClick={() => setIndex((index + photos.length - 1) % photos.length)}
            >
              ←
            </button>
            {index + 1} / {photos.length}
            <button
              aria-label="Volgende foto"
              onClick={() => setIndex((index + 1) % photos.length)}
            >
              →
            </button>
          </div>
        )}
      </div>
    )
  );
}
function Instructions({ recipe: r, shoppingUrl }: { recipe: Recipe; shoppingUrl: string }) {
  const base = parseInt(r.porties ?? "", 10) || 0;
  const [amount, setAmount] = useState(base);
  return (
    <div className={s.columns}>
      <section className={s.panel}>
        <h2>Ingrediënten</h2>
        {!!base && (
          <div className={s.portions}>
            <button
              aria-label="Minder porties"
              disabled={amount <= 1}
              onClick={() => setAmount(amount - 1)}
            >
              −
            </button>
            <output>
              {amount} {r.porties?.replace(/^\d+\s*/, "")}
            </output>
            <button
              aria-label="Meer porties"
              disabled={amount >= 1000}
              onClick={() => setAmount(amount + 1)}
            >
              +
            </button>
          </div>
        )}
        {r.ingredienten.length > 0 && (
          <div className={s.shopping}>
            <a className={s.primary} href={shoppingUrl} target="_blank" rel="noopener noreferrer">
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M2 3h3l3 13h11l3-10H6" />
                <circle cx="9" cy="20" r="1.25" />
                <circle cx="18" cy="20" r="1.25" />
              </svg>
              Boodschappen bij AH <span aria-hidden="true">↗</span>
            </a>
            {amount !== base && (
              <small>Stel ook op de boodschappenpagina het aantal in op {amount}.</small>
            )}
          </div>
        )}
        {r.ingredienten.map((item, i) => (
          <div key={i}>
            {item.group && item.group !== r.ingredienten[i - 1]?.group && <h3>{item.group}</h3>}
            <label className={s.check}>
              <input type="checkbox" />
              <span>{ingredient(item, base ? amount / base : 1)}</span>
            </label>
          </div>
        ))}
        {!r.ingredienten.length && <p>Geen ingrediënten vermeld.</p>}
        {amount !== base && (
          <small>
            Alleen de hoeveelheden in deze lijst zijn omgerekend.{" "}
            <button className={s.link} onClick={() => setAmount(base)}>
              Herstel
            </button>
          </small>
        )}
      </section>
      <section>
        <h2>Bereiding</h2>
        {r.stappen.map((step) => (
          <label className={s.step} key={step.nr}>
            <input type="checkbox" aria-label={`Stap ${step.nr} klaar`} />
            <b>{step.nr}</b>
            <span>{step.tekst}</span>
          </label>
        ))}
        {!r.stappen.length && <p>Geen stappen vermeld.</p>}
        {r.opmerkingen && <p className={s.note}>{r.opmerkingen}</p>}
        {r.bron && <small>Bron: {r.bron}</small>}
      </section>
    </div>
  );
}
function CookLog({ kitchen, id, changed }: Pick<Props, "kitchen" | "id" | "changed">) {
  const [stars, setStars] = useState(0);
  const [saved, setSaved] = useState(false);
  const { run, error, pending } = useAction(kitchen);
  if (saved)
    return (
      <p className={s.herb} role="status">
        ✓ Kookbeurt opgeslagen.
      </p>
    );
  return (
    <form
      className={`${s.panel} ${s.stack}`}
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        const notes = String(data.get("notes")),
          adjustments = String(data.get("adjustments"));
        void run(async (ctx) => {
          await kitchen.log({ recipeId: id, stars, notes, adjustments }, ctx);
          setSaved(true);
          changed();
        });
      }}
    >
      <h2>Gekookt?</h2>
      <div className={s.stars} role="group" aria-label="Beoordeling">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            type="button"
            key={n}
            disabled={pending}
            aria-label={`${n} van 5 sterren`}
            aria-pressed={stars === n}
            data-lit={n <= stars}
            onClick={() => setStars(n)}
          >
            ★
          </button>
        ))}
      </div>
      <label>
        Hoe was het?
        <textarea disabled={pending} name="notes" maxLength={4000} rows={2} />
      </label>
      <label>
        Wat zou je aanpassen?
        <textarea disabled={pending} name="adjustments" maxLength={4000} rows={2} />
      </label>
      {error && <p role="alert">{error}</p>}
      <button className={s.primary} disabled={!stars || pending}>
        {pending ? "Opslaan…" : "Kookbeurt opslaan"}
      </button>
    </form>
  );
}
