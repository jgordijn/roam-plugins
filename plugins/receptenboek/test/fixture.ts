export const key = `rbt_${"A".repeat(43)}`;
export const api = "https://api.example.org";
export const item = {
  id: "r_1",
  titel: "Tomatensoep met basilicum",
  omschrijving: "Een fluweelzachte soep van geroosterde tomaten.",
  status: "klaar",
  minuten: 25,
  tags: ["Soep", "Vegetarisch"],
  gemiddeldeSterren: 4.5,
  keerGekookt: 2,
  laatstGekookt: null,
};
export const page = {
  begrepenAls: [],
  totaal: 1,
  nextOffset: null,
  resultaten: [{ ...item, score: 1, waarom: [] }],
};
export const recipe = {
  ...item,
  versie: 1,
  porties: "2 personen",
  opmerkingen: null,
  bron: null,
  onduidelijk: null,
  ingredienten: [
    {
      tekst: "500 g tomaten",
      group: null,
      quantity: 500,
      quantityMax: null,
      unit: "g",
      name: "tomaten",
      note: null,
    },
  ],
  stappen: [
    { nr: 1, tekst: "Rooster de tomaten en pureer ze met de basilicum.", timerSeconden: null },
  ],
  kookbeurten: [],
  reacties: [],
  fotos: [],
};
export function reply(value: unknown) {
  return Response.json({
    jsonrpc: "2.0",
    id: 1,
    result: { content: [{ type: "text", text: JSON.stringify(value) }] },
  });
}
