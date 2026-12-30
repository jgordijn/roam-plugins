import { checkValue, invalid } from "@earendil-works/pi-roam/v1";
import {
  detail,
  messages,
  page,
  type Log,
  type Page,
  type Recipe,
  type Search,
} from "./contract.ts";

export function problem(code: "key" | "config" | "busy" | "offline" | "format" | "uncertain") {
  return invalid("args", `Receptenboek: ${code}`, { message: messages.message(code) });
}
function origin(value: unknown) {
  if (typeof value !== "string") throw problem("config");
  const url = new URL(value);
  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    url.pathname !== "/"
  )
    throw problem("config");
  return url.origin;
}
export function parseConfig(raw: string) {
  try {
    const config = JSON.parse(raw);
    return { web: origin(config.web), api: origin(config.api) };
  } catch {
    throw problem("config");
  }
}

// This MCP endpoint is stateless and replies with a JSON text block, not a stream.
export function client(api: string, key: string, send = fetch) {
  if (!/^rbt_[\w-]{43}$/.test(key)) throw problem("key");
  async function call(name: "search_recipes" | "get_recipe" | "add_cook_log", args: object) {
    const writing = name === "add_cook_log";
    const response = await send(`${api}/mcp`, {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(30000),
      headers: {
        authorization: `Bearer ${key}`,
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: { name, arguments: args },
      }),
    }).catch(() => {
      throw problem(writing ? "uncertain" : "offline");
    });
    if (response.status === 401 || response.status === 403) throw problem("key");
    if (!response.ok) throw problem(writing ? "uncertain" : "offline");
    try {
      const envelope = (await response.json()) as {
        id: number;
        result?: { isError?: boolean; content: { type: string; text: string }[] };
      };
      const block = envelope.result?.content[0];
      if (envelope.id !== 1 || envelope.result?.isError || block?.type !== "text")
        throw problem("format");
      return JSON.parse(block.text);
    } catch {
      throw problem(writing ? "uncertain" : "format");
    }
  }
  return {
    async search({ query, quick, favorite, never, offset, sort }: Search): Promise<Page> {
      const data = await call("search_recipes", {
        query,
        offset,
        sort,
        limit: 18,
        maxMinutes: quick ? 30 : undefined,
        minStars: favorite ? 4 : undefined,
        neverCooked: never,
      });
      if (checkValue(page, data)) throw problem("format");
      return data;
    },
    async read(id: string): Promise<Recipe> {
      const data = await call("get_recipe", { id });
      if (data?.id !== id || !Array.isArray(data.fotos)) throw problem("format");
      // Do not forward arbitrary external links, AI state or unrelated fields to the page.
      const recipe = {
        id,
        titel: data.titel,
        omschrijving: data.omschrijving,
        minuten: data.minuten,
        tags: data.tags,
        gemiddeldeSterren: data.gemiddeldeSterren,
        keerGekookt: data.keerGekookt,
        status: data.status,
        laatstGekookt: data.laatstGekookt,
        porties: data.porties,
        opmerkingen: data.opmerkingen,
        bron: data.bron,
        onduidelijk: data.onduidelijk,
        ingredienten: data.ingredienten,
        stappen: data.stappen,
        kookbeurten: data.kookbeurten,
        reacties: data.reacties,
        fotos: data.fotos.filter(
          (f: { url?: unknown }) =>
            typeof f?.url === "string" &&
            f.url.startsWith(`${api}/media/`) &&
            new URL(f.url).origin === api,
        ),
      };
      if (checkValue(detail, recipe)) throw problem("format");
      return recipe;
    },
    async log(input: Log) {
      // No automatic retries: the MCP tool does not take an idempotency key.
      if ((await call("add_cook_log", input))?.opgeslagen !== true) throw problem("uncertain");
    },
  };
}
