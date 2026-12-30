import {
  defineFacet,
  callerKeyOf,
  forbidden,
  invalid,
  str,
  obj,
  type Caller,
  type Ctx,
  type PiRoamPrincipal,
} from "@earendil-works/pi-roam/v1";
import { thingServer, OwnerAccess } from "@earendil-works/pi-roam/v1/server";
import { Secrets, withSecret } from "@earendil-works/pi-roam/v1/server/secrets";
import { Request, Target, messages } from "./contract.ts";
import { secure } from "./plugin.ts";
import { check, destination } from "./delivery.ts";

const record = secure.thingValue(Request, "record", {
  version: 1,
  schema: obj({ target: Target, status: str(), owner: str(), token: str() }),
  empty: {
    target: { url: "-", username: "" },
    status: "Wacht op toestemming",
    owner: "",
    token: "",
  },
});
const denied = () =>
  forbidden("secure input: owner required", {
    message: messages.message("denied"),
  });
const bad = () =>
  invalid("args", "secure input failed", { message: messages.message("bad") });
async function owner(caller: Caller, ctx: Ctx<PiRoamPrincipal>) {
  if (
    caller.kind !== "person" ||
    !(await ctx.get(OwnerAccess, { callerKey: callerKeyOf(caller) })).owner
      .value
  )
    throw denied();
  return caller.person;
}
const active = new Set<string>();
export default defineFacet((host) => {
  thingServer(host, Request, {
    values: [record],
    making: async ({ thing, input }, ctx) => {
      let url: string;
      try {
        url = destination(input.url, input.username);
      } catch {
        throw bad();
      }
      await record.start(
        thing,
        {
          target: { url, username: input.username },
          status: "Wacht op toestemming",
          owner: "",
          token: "",
        },
        ctx,
      );
    },
    implement: ({ thing, self, caller }) => {
      const row = record.at(self, thing);
      async function exclusive(
        ctx: Ctx<PiRoamPrincipal>,
        run: (person: string) => Promise<void>,
      ) {
        const person = await owner(caller, ctx);
        if (active.has(thing)) throw bad();
        active.add(thing);
        try {
          const savedBy = row.value.value.owner;
          if (savedBy && savedBy !== person) throw denied();
          await run(person);
          return null;
        } finally {
          active.delete(thing);
        }
      }
      return {
        info: () =>
          self.derive([row.value], ([{ target, status, token }]) => ({
            target,
            status,
            saved: !!token,
          })),
        cancel: (ctx) =>
          exclusive(ctx, async () => {
            await row.update((r) => ({ ...r, status: "Geannuleerd" }), ctx);
          }),
        forget: (ctx) =>
          exclusive(ctx, async () => {
            const secrets = await ctx.get(Secrets, {});
            await secrets.keepOnly({ thing, tokens: [] }, ctx);
            await row.update(
              (r) => ({ ...r, owner: "", token: "", status: "Verwijderd" }),
              ctx,
            );
          }),
        approve: ({ value, save, reuse }, ctx) =>
          exclusive(ctx, async (person) => {
            const { target, token } = row.value.value;
            if (reuse !== !!token || (reuse ? !!value || save : !value))
              throw bad();
            const bytes = new TextEncoder().encode(value);
            try {
              const deliver = (data: Uint8Array) => check(target, data);
              const result = reuse
                ? await withSecret(
                    await ctx.get(Secrets, {}),
                    { thing, token },
                    deliver,
                    ctx,
                  )
                : await deliver(bytes);
              if (save && /^HTTP 2\d\d$/.test(result)) {
                const secrets = await ctx.get(Secrets, {});
                const handle = await secrets.put({ thing, value: bytes }, ctx);
                try {
                  await row.update(
                    (r) => ({
                      ...r,
                      owner: person,
                      token: handle,
                      status: result,
                    }),
                    ctx,
                  );
                } catch (e) {
                  await secrets.remove({ thing, token: handle }, ctx);
                  throw e;
                }
              } else await row.update((r) => ({ ...r, status: result }), ctx);
            } catch {
              throw bad();
            } finally {
              bytes.fill(0);
            }
          }),
      };
    },
  });
});
