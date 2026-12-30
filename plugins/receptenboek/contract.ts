import {
  arr,
  bool,
  bytes,
  int,
  method,
  nul,
  num,
  obj,
  oneOf,
  str,
  union,
  type Static,
} from "@earendil-works/pi-roam/v1";
import { AttemptId, flowOf } from "@earendil-works/pi-roam/v1/auth";
import { recipes } from "./plugin.ts";

export const messages = recipes.messages({
  en: {
    title: "Receptenboek",
    cook: "Recepten bekijken en kookbeurten opslaan",
    denied: "Alleen de Pi-eigenaar die dit boek heeft gekoppeld heeft toegang.",
    config:
      "Controleer de web- en API-adressen in ~/.config/receptenboek/roam.json op de Pi-server.",
    key: "De toegang is verlopen. Kies Koppeling en koppel je boek opnieuw.",
    signIn: "Koppelen met je passkey",
    offline: "Kan het receptenboek niet bereiken. Probeer het opnieuw.",
    format: "Het receptenboek kon deze aanvraag niet verwerken.",
    busy: "De koppeling wordt al gewijzigd. Probeer het zo opnieuw.",
    uncertain: "Opslaan niet bevestigd. Controleer je kookbeurten voordat je het opnieuw probeert.",
  },
});
export const App = recipes.app("app");
export const recipeId = str({ pattern: "^[a-zA-Z0-9_-]{1,100}$" });
const text = union([str(), nul()]);
const number = union([num(), nul()]);
const summary = {
  id: recipeId,
  titel: str(),
  omschrijving: text,
  minuten: number,
  tags: arr(str()),
  gemiddeldeSterren: number,
  keerGekookt: int(),
  status: str(),
  laatstGekookt: text,
};
const search = obj({
  query: str({ max: 300 }),
  sort: oneOf("recent", "az", "sterren"),
  quick: bool(),
  favorite: bool(),
  never: bool(),
  offset: int({ min: 0, max: 100000 }),
});
export const page = obj({
  begrepenAls: arr(str()),
  totaal: int(),
  nextOffset: union([int({ min: 0 }), nul()]),
  resultaten: arr(obj({ ...summary, score: num(), waarom: arr(str()) })),
});
export const detail = obj({
  ...summary,
  porties: text,
  opmerkingen: text,
  bron: text,
  onduidelijk: text,
  ingredienten: arr(
    obj({
      tekst: str(),
      group: text,
      quantity: number,
      quantityMax: number,
      unit: text,
      name: str(),
      note: text,
    }),
  ),
  stappen: arr(obj({ nr: int(), tekst: str(), timerSeconden: number })),
  kookbeurten: arr(
    obj({ datum: str(), door: str(), sterren: int(), notities: text, aanpassingen: text }),
  ),
  reacties: arr(obj({ datum: str(), door: str(), tekst: str() })),
  fotos: arr(obj({ soort: str(), url: str() })),
});
const log = obj({
  recipeId,
  stars: int({ min: 1, max: 5 }),
  notes: str({ max: 4000 }),
  adjustments: str({ max: 4000 }),
});
const connection = obj({ web: str(), linked: bool() });
export type Search = Static<typeof search>;
export type Page = Static<typeof page>;
export type Recipe = Static<typeof detail>;
export type Log = Static<typeof log>;
export type Connection = Static<typeof connection>;
const BookV1 = recipes.thing("book", {
  version: 1,
  seed: { name: "Receptenboek", input: {} },
  input: obj({}),
  state: {},
  methods: {
    status: method(obj({}), connection),
    connect: method(obj({ key: str({ max: 256 }) }), connection),
    disconnect: method(obj({}), connection),
    search: method(search, page),
    read: method(obj({ id: recipeId }), detail),
    log: method(log),
  },
  ticks: {
    cook: {
      label: messages.message("cook"),
      for: "people",
      gives: ["status", "connect", "disconnect", "search", "read", "log"],
    },
  },
});

// Older installations keep their existing Vault reference until they sign in again.
const BookV2 = BookV1.evolve((e) =>
  e
    .removeMethod("connect")
    .addMethod("startSignIn", obj({}), AttemptId)
    .addMethod("finishSignIn", obj({ attempt: AttemptId }), connection)
    .changeTick("cook", {
      gives: ["status", "startSignIn", "finishSignIn", "disconnect", "search", "read", "log"],
    }),
);
// The MCP search result has no image. A card names its recipe; the gallery
// already has an exact signed media address from the recipe response.
const source = union([obj({ id: recipeId }), obj({ url: str({ max: 2048 }) })]);
export const maxPhotoBytes = 1_900_000;
const image = obj({
  url: str(),
  mime: oneOf("image/jpeg", "image/png", "image/webp"),
  data: bytes({ min: 1, max: maxPhotoBytes }),
});
export type PhotoSource = Static<typeof source>;
export type ImageData = Static<typeof image>;
export const Book = BookV2.evolve((e) =>
  e
    .addMethod("photo", source, union([image, nul()]))
    .changeTick("cook", {
      gives: [
        "status",
        "startSignIn",
        "finishSignIn",
        "disconnect",
        "search",
        "read",
        "log",
        "photo",
      ],
    }),
);
export const flow = flowOf(Book);
