import { defineFacet, obj, opt, str } from "@earendil-works/pi-roam/v1";
import { chord } from "@earendil-works/pi-roam/v1/worker";
import {
  answered,
  defineTool,
  getThingWith,
  makeAsAgents,
  thingTools,
} from "@earendil-works/pi-roam/v1/worker/harness";
import { Request, RequestId, Info } from "./contract.ts";
export default defineFacet((_host, self) => {
  thingTools(self, Request, {
    description:
      "Secure password or token input through Pi Vault. Never ask for secrets in chat.",
    tools: ({ here }) => [
      defineTool({
        name: "request",
        description:
          "Create a secure HTTPS GET authentication check. Optional public label for the Vault list, never include a secret. Public URL only, no query or credentials. Public username for Basic, empty string for Bearer. Immediately call inline with the returned request id to show the password field in the conversation. Never collect secrets. Only HTTP status is returned via status.",
        parameters: obj({
          url: str({ min: 1, max: 1500 }),
          username: str({ max: 128 }),
          label: opt(str({ min: 1, max: 100 })),
        }),
        structuredOutputSchema: obj({ request: RequestId }),
        execute: async ({ label, ...input }, _api, context) =>
          answered({
            request: await chord(
              (ctx) =>
                makeAsAgents(
                  here,
                  undefined,
                  Request,
                  {
                    name:
                      label?.trim() ||
                      (input.url === "https://demo.invalid/"
                        ? "Lokale kluistest"
                        : new URL(input.url).host +
                          " · " +
                          (input.username ? "Basic" : "Bearer")),
                    input,
                  },
                  ctx,
                ),
              context,
            ),
          }),
      }),
      defineTool({
        name: "inline",
        description:
          "Show this request's secure input form inline in the transcript. Only pass the request id, never a secret.",
        parameters: obj({ request: RequestId }),
        structuredOutputSchema: obj({ request: RequestId }),
        execute: async ({ request }, api, context) => {
          await chord(async (ctx) => {
            await getThingWith(Request, request, "read", ctx);
          }, context);
          await api.details({ request }, context);
          return { ...answered({ request }), details: { request } };
        },
      }),
      defineTool({
        name: "status",
        description:
          "Read authentication check status; re-open the same request for manual reuse.",
        parameters: obj({ request: RequestId }),
        structuredOutputSchema: Info,
        replay: "safe",
        execute: async ({ request }, _api, context) =>
          answered(
            await chord(
              async (ctx) =>
                (await getThingWith(Request, request, "read", ctx)).info.value,
              context,
            ),
          ),
      }),
    ],
  });
});
