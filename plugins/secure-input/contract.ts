import {
  bool,
  editor,
  viewer,
  str,
  obj,
  method,
  type IdOf,
} from "@earendil-works/pi-roam/v1";
import { secure } from "./plugin.ts";
export const messages = secure.messages({
  en: {
    title: "Secure Input",
    read: "View request",
    manage: "Manage private credential",
    use: "Approve as owner",
    denied: "Only the Pi owner who saved this credential can use it.",
    bad: "Invalid request or secure operation failed.",
  },
});
export const View = secure.view("request");
export const Target = obj({
  url: str({ min: 1, max: 1500 }),
  username: str({ max: 128 }),
});
export const Info = obj({ target: Target, status: str(), saved: bool() });
const RequestV1 = secure.thing("request", {
  version: 1,
  make: { atLeast: editor },
  input: Target,
  state: { info: Info },
  methods: {
    approve: method(
      obj({ value: str({ max: 4096 }), save: bool(), reuse: bool() }),
    ),
    forget: method(),
    cancel: method(),
  },
  ticks: {
    read: { label: messages.message("read"), gives: ["info"], atLeast: viewer },
    use: {
      label: messages.message("use"),
      for: "people",
      gives: ["read", "approve", "forget", "cancel"],
      atLeast: editor,
    },
  },
});
// Separate human-only RPCs. The state and worker tools remain metadata-only.
export const Request = RequestV1.evolve(
  (e) =>
    e
      .addMethod("reveal", obj({}), str({ max: 4096 }))
      .addMethod(
        "replaceSecret",
        obj({ value: str({ min: 1, max: 4096 }) }),
        obj({}),
      )
      .addTick("manage", {
        label: messages.message("manage"),
        gives: ["reveal", "replaceSecret"],
      }),
  { for: { manage: "people" }, atLeast: { manage: editor } },
);
export const RequestId = str<IdOf<typeof Request>>();

// Reserved non-routable target. No credential with this destination leaves Pi.
export const LOCAL_TEST = "https://demo.invalid/";
export const WAITING = "Wacht op toestemming";
