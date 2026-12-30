import assert from "node:assert/strict";
import { it } from "node:test";
import { BACKGROUND_CONTEXT } from "@earendil-works/pi-roam/v1";
import { kindServer } from "@earendil-works/pi-roam/v1/testing";
import { client, parseConfig } from "../client.ts";
import { Book } from "../contract.ts";
import { recipes } from "../plugin.ts";
import { ingredient } from "../scale.ts";
import server from "../server.ts";
import { api, key, page, recipe, reply } from "./fixture.ts";

it("does not give a non-owner access even with Admin on the book", async () => {
  const k = await kindServer(
    { name: recipes.name, root: import.meta.dirname + "/..", server },
    Book,
    BACKGROUND_CONTEXT,
  );
  try {
    const user = await k.person("Guest");
    const thing = await k.thingIn(k.pi);
    await assert.rejects(k.granted(user, k.pi, thing), { code: "forbidden" });
    await k.role(k.pi, thing, { kind: "person", person: user.person }, "admin");
    await k.holding(user, k.pi, thing, async (ref, ctx) => {
      assert.ok(ref.read && ref.disconnect && ref.startSignIn && ref.photo);
      await assert.rejects(ref.photo({ id: recipe.id }, ctx), { code: "forbidden" });
      await assert.rejects(ref.read({ id: recipe.id }, ctx), { code: "forbidden" });
      await assert.rejects(ref.startSignIn({}, ctx), { code: "forbidden" });
      await assert.rejects(ref.disconnect({}, ctx), { code: "forbidden" });
    });
  } finally {
    await k.close();
  }
});

it("only accepts HTTPS origins and MCP access tokens, never web session keys", () => {
  for (const bad of [
    "http://book.example.org",
    "https://a@b.example.org",
    "https://a.example.org/path",
    "https://a.example.org?secret",
  ])
    assert.throws(() => parseConfig(JSON.stringify({ api: bad, web: api })));
  assert.throws(() => client(api, key.replace("rbt_", "rbs_")));
});

it("translates filters and pagination to a stateless MCP call", async () => {
  const book = client(api, key, async (url, init) => {
    assert.equal(url, api + "/mcp");
    assert.equal(init?.redirect, "error");
    assert.equal(new Headers(init?.headers).get("authorization"), `Bearer ${key}`);
    const request = JSON.parse(String(init?.body));
    assert.equal(request.method, "tools/call");
    assert.deepEqual(request.params, {
      name: "search_recipes",
      arguments: {
        query: "soep",
        offset: 18,
        limit: 18,
        sort: "recent",
        minStars: 4,
        maxMinutes: 30,
        neverCooked: false,
      },
    });
    return reply(page);
  });
  assert.deepEqual(
    await book.search({
      query: "soep",
      offset: 18,
      sort: "recent",
      quick: true,
      favorite: true,
      never: false,
    }),
    page,
  );
});

it("filters external photo URLs and refuses malformed data", async () => {
  const photo = { soort: "gerecht", url: api + "/media/med_123/full?e=1&s=test" };
  const book = client(api, key, async () =>
    reply({ ...recipe, fotos: [photo, { ...photo, url: "https://other.example.org/media/123" }] }),
  );
  assert.deepEqual((await book.read(recipe.id)).fotos, [photo]);
  await assert.rejects(book.read("r_wrong"));
  await assert.rejects(client(api, key, async () => reply({})).read(recipe.id));
});

it("does not automatically resend uncertain writes or return upstream errors", async () => {
  let attempts = 0;
  const book = client(api, key, async () => {
    attempts++;
    throw new Error(key);
  });
  await assert.rejects(
    book.log({ recipeId: recipe.id, stars: 3, notes: "", adjustments: "" }),
    (e) => !String(e).includes(key),
  );
  assert.equal(attempts, 1);
});

it("scales ranges and preserves ingredients without amounts", () => {
  const item = {
    ...recipe.ingredienten[0]!,
    quantity: 1,
    quantityMax: 2,
    unit: null,
    name: "ui",
    note: "gesnipperd",
  };
  assert.equal(ingredient(item, 1.5), "1,5–3 ui, gesnipperd");
  assert.equal(
    ingredient({ ...item, tekst: "zout naar smaak", quantity: null, quantityMax: null }, 2),
    "zout naar smaak",
  );
});

it("fetches only signed book media without credentials or redirects", async () => {
  const url = `${api}/media/med_123/full?e=1&s=abc`;
  const calls: string[] = [];
  const book = client(api, key, async (input, init) => {
    calls.push(String(input));
    assert.equal(new Headers(init?.headers).get("authorization"), null);
    assert.equal(init?.redirect, "error");
    return new Response(new Uint8Array([1, 2]), { headers: { "Content-Type": "image/jpeg" } });
  });
  for (const bad of [
    `${api}/media/a/full`,
    url.replace(api, "https://other.example.org"),
    url.replace("med_123", ".."),
    url.replace("/media/", "/api/"),
  ])
    await assert.rejects(book.photo({ url: bad }));
  const image = await book.photo({ url });
  assert.equal(image?.data.length, 2);
  assert.deepEqual(calls, [url]);
});

it("handles missing covers, wrong formats and oversized images", async () => {
  const url = `${api}/media/med_123/full?e=1&s=abc`;
  assert.equal(await client(api, key, async () => reply(recipe)).photo({ id: recipe.id }), null);
  for (const [type, size] of [
    ["image/svg+xml", 1],
    ["image/webp", 1_900_001],
  ] as const) {
    const b = client(
      api,
      key,
      async () => new Response(new Uint8Array(size), { headers: { "content-type": type } }),
    );
    await assert.rejects(b.photo({ url }));
  }
});
