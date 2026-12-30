import type { Recipe } from "./contract.ts";
const amount = new Intl.NumberFormat("nl-NL", { maximumSignificantDigits: 3, useGrouping: false });
export function ingredient(item: Recipe["ingredienten"][number], factor: number) {
  if (factor === 1 || item.quantity === null) return item.tekst;
  const min = amount.format(item.quantity * factor);
  const max = item.quantityMax === null ? "" : amount.format(item.quantityMax * factor);
  const range = max && max !== min ? `${min}–${max}` : min;
  return (
    [range, item.unit, item.name].filter(Boolean).join(" ") + (item.note ? `, ${item.note}` : "")
  );
}
