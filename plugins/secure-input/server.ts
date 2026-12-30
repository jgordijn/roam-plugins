import {
  defineFacet,
  sessionOf,
  until,
  withAbortSignal,
  callerKeyOf,
  forbidden,
  invalid,
  str,
  obj,
  type Caller,
  type Ctx,
  type PiRoamPrincipal,
} from "@earendil-works/pi-roam/v1";
import {
  thingServer,
  OwnerAccess,
  ServerRuntime,
  SessionAccess,
  WorkspaceKindOf,
  Gives,
} from "@earendil-works/pi-roam/v1/server";
import { Secrets, withSecret } from "@earendil-works/pi-roam/v1/server/secrets";
import {
  SessionControl,
  SessionWorkspace,
} from "@earendil-works/pi-roam/v1/sessions";
import { randomUUID } from "node:crypto";
import { LOCAL_TEST, WAITING, Request, Target, messages } from "./contract.ts";
import { secure } from "./plugin.ts";
import { deliverCredential, destination } from "./delivery.ts";

const record = secure.thingValue(Request, "record", {
  version: 1,
  schema: obj({ target: Target, status: str(), owner: str(), token: str() }),
  empty: {
    target: { url: "-", username: "" },
    status: WAITING,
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
    accepts: { 1: {} },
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
          status: WAITING,
          owner: "",
          token: "",
        },
        ctx,
      );
    },
    implement: ({ thing, self, caller, workspace }) => {
      const runtime = self.registry(ServerRuntime);
      const given = self.get(Gives, {
        workspace,
        callerKey: callerKeyOf(caller),
      }).answers;
      const place = self.get(WorkspaceKindOf, { workspace }).kind;
      // Post only a server-generated receipt, never the field, token, URL or username.
      async function notify(
        ctx: Ctx<PiRoamPrincipal>,
        status: string,
        saved: boolean,
      ) {
        const person = ctx.principal;
        if (
          person?.kind !== "person" ||
          caller.kind !== "person" ||
          person.person !== caller.person ||
          (await until(given, () => true, ctx))[thing]?.depth !== 0 ||
          (await until(place, () => true, ctx)) !== SessionWorkspace.name
        )
          throw denied();
        const session = sessionOf(workspace);
        const access = await ctx.get(SessionAccess, {
          session,
          callerKey: callerKeyOf(caller),
        });
        const watch = new AbortController(),
          lost = new AbortController();
        try {
          if (
            !(
              await until(access.answer, (a) => a !== undefined, ctx)
            )?.ticks.includes("send")
          )
            throw denied();
          void until(
            access.answer,
            (a) => !a?.ticks.includes("send"),
            withAbortSignal(watch.signal, ctx),
          ).then(
            () => lost.abort(),
            () => {
              if (!watch.signal.aborted) lost.abort();
            },
          );
          await runtime.value.host.root(
            async (root) =>
              (await root.get(SessionControl, { session })).send(
                {
                  text:
                    "🔒 Secure Input: " +
                    status +
                    " · " +
                    (saved ? "Opgeslagen in Pi Vault" : "Niet opgeslagen") +
                    ".",
                  author: {
                    kind: "person",
                    person: person.person,
                    name: person.name,
                  },
                  whenBusy: "followUp",
                  requestId: thing + ":" + randomUUID(),
                },
                root,
              ),
            withAbortSignal(lost.signal, ctx),
          );
        } finally {
          watch.abort();
          access.release();
        }
      }
      async function receipt(
        ctx: Ctx<PiRoamPrincipal>,
        status: string,
        saved: boolean,
      ) {
        try {
          await notify(ctx, status, saved);
        } catch {
          await row.update(
            (r) => ({ ...r, status: status + " · Chatmelding mislukt" }),
            ctx,
          );
        }
      }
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
      function savedToken(ctx: Ctx<PiRoamPrincipal>, person: string) {
        const { owner, token } = row.value.value;
        if (
          !token ||
          owner !== person ||
          ctx.principal?.kind !== "person" ||
          ctx.principal.person !== person
        )
          throw denied();
        return token;
      }
      return {
        reveal: async (_args, ctx) => {
          let result = "";
          await exclusive(ctx, async (person) => {
            const token = savedToken(ctx, person);
            result = await withSecret(
              await ctx.get(Secrets, {}),
              { thing, token },
              (bytes) =>
                new TextDecoder("utf-8", { ignoreBOM: true }).decode(bytes),
              ctx,
            );
          });
          return result;
        },
        replaceSecret: async ({ value }, ctx) => {
          await exclusive(ctx, async (person) => {
            const token = savedToken(ctx, person);
            const bytes = new TextEncoder().encode(value);
            try {
              await (
                await ctx.get(Secrets, {})
              ).replace({ thing, token, value: bytes }, ctx);
              await row.update(
                (r) => ({
                  ...r,
                  status: "Gewijzigd in Pi Vault · niet getest",
                }),
                ctx,
              );
            } finally {
              bytes.fill(0);
            }
          });
          return {};
        },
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
            let outcome: string;
            let saved = !!token;
            try {
              const local = target.url === LOCAL_TEST;
              const deliver = (data: Uint8Array) =>
                deliverCredential(target, data, reuse);
              const result = reuse
                ? await withSecret(
                    await ctx.get(Secrets, {}),
                    { thing, token },
                    deliver,
                    ctx,
                  )
                : await deliver(bytes);
              const store = save && (local || /^HTTP 2\d\d$/.test(result));
              if (store) {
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
              outcome = result;
              saved = store || reuse;
            } catch {
              const failure = "Verwerking mislukt";
              await row.update((r) => ({ ...r, status: failure }), ctx);
              outcome = failure;
            } finally {
              bytes.fill(0);
            }
            await receipt(ctx, outcome, saved);
          }),
      };
    },
  });
});
