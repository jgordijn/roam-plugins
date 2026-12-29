import {
  type Static,
  arr,
  bool,
  method,
  num,
  obj,
  str,
} from "@earendil-works/pi-roam/v1";
import { kia } from "./plugin.ts";
export const messages = kia.messages({
  en: { title: "Kia EV6", review: "View and classify trips" },
});
const trip = obj({
  id: str(),
  time: str(),
  km: num(),
  start: str(),
  end: str(),
  category: str(),
  description: str(),
  allocated: bool(),
});
const month = obj({
  period: str(),
  private: num(),
  business: num(),
  unknown: num(),
  total: num(),
});
const result = obj({ trips: arr(trip), error: str(), month });
const field = str({ max: 500 });
const save = obj({
  before: trip,
  category: str({ pattern: "^(private|business)$" }),
  description: field,
  start: field,
  end: field,
});
export type Result = Static<typeof result>;
export type Save = Static<typeof save>;
export type Trip = Static<typeof trip>;
export const Trips = kia.thing("trips", {
  version: 1,
  seed: { name: "Kia EV6", input: {} },
  input: obj({}),
  state: {},
  methods: { list: method(obj({}), result), save: method(save, result) },
  ticks: {
    review: {
      label: messages.message("review"),
      for: "people",
      gives: ["list", "save"],
    },
  },
});
