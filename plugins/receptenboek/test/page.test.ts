import { createHash } from "node:crypto";
import { it } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as ctx } from "@earendil-works/pi-roam/v1";
import { BROWSER_SKIP, DESKTOP, PHONE, openPage, owner } from "@earendil-works/pi-roam/v1/testing";
import { api, key, page, recipe, reply } from "./fixture.ts";

it(
  "links with OAuth and PKCE, rotates the token, opens photos, scales, logs once and disconnects",
  { skip: BROWSER_SKIP, timeout: 30000 },
  async (t) => {
    const home = await mkdtemp(join(tmpdir(), "book-test-"));
    const old = process.env.HOME;
    process.env.HOME = home;
    t.after(async () => {
      process.env.HOME = old;
      await rm(home, { recursive: true, force: true });
    });
    const dir = join(home, ".config", "receptenboek");
    await mkdir(dir, { recursive: true });
    await writeFile(
      join(dir, "roam.json"),
      JSON.stringify({ web: "https://book.example.org", api }),
    );
    const send = globalThis.fetch;
    const logs: unknown[] = [];
    const downloads: string[] = [];
    const fotos = [
      { soort: "kaartje", url: api + "/media/med_card/full?e=1&s=test" },
      { soort: "gerecht", url: api + "/media/med_dish/full?e=1&s=test" },
    ];
    const grants: string[] = [];
    const headers: string[] = [];
    let redirect = "",
      verifier = "",
      clientName = "";
    t.mock.method(globalThis, "fetch", async (url: string | URL, init: RequestInit) => {
      const address = new URL(url);
      if (address.origin !== api) return send(url, init);
      if (address.pathname.startsWith("/.well-known/oauth-protected-resource"))
        return Response.json({
          resource: api + "/mcp",
          authorization_servers: [api],
          scopes_supported: ["recepten"],
        });
      if (address.pathname.startsWith("/.well-known/oauth-authorization-server"))
        return Response.json({
          issuer: api,
          authorization_endpoint: api + "/oauth/authorize",
          registration_endpoint: api + "/oauth/register",
          token_endpoint: api + "/oauth/token",
          response_types_supported: ["code"],
          grant_types_supported: ["authorization_code", "refresh_token"],
          code_challenge_methods_supported: ["S256"],
          authorization_response_iss_parameter_supported: true,
          token_endpoint_auth_methods_supported: ["none"],
          scopes_supported: ["recepten"],
        });
      if (address.pathname === "/oauth/register") {
        const body = JSON.parse(String(init.body));
        redirect = body.redirect_uris[0];
        clientName = body.client_name;
        return Response.json({ client_id: "cli_test", ...body }, { status: 201 });
      }
      if (address.pathname === "/oauth/token") {
        const form = new URLSearchParams(String(init.body));
        grants.push(form.get("grant_type")!);
        if (grants.length === 1) {
          verifier = form.get("code_verifier")!;
          return Response.json({
            access_token: `rbt_${"C".repeat(43)}`,
            refresh_token: "refresh1",
            expires_in: 1,
            scope: "recepten",
            token_type: "Bearer",
          });
        }
        if (form.get("refresh_token") !== "refresh1" || form.get("client_id") !== "cli_test")
          return Response.json({ error: "invalid_grant" }, { status: 400 });
        return Response.json({
          access_token: key,
          refresh_token: "refresh2",
          expires_in: 86400,
          scope: "recepten",
          token_type: "Bearer",
        });
      }
      if (address.pathname.startsWith("/media/")) {
        downloads.push(address.href);
        const png = Buffer.from(
          "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
          "base64",
        );
        return new Response(png, { headers: { "content-type": "image/png" } });
      }
      if (address.pathname !== "/mcp") return new Response(null, { status: 404 });
      headers.push(new Headers(init.headers).get("authorization")!);
      const { params } = JSON.parse(String(init.body));
      if (params.name === "add_cook_log") {
        logs.push(params.arguments);
        return reply({ opgeslagen: true });
      }
      return reply(params.name === "get_recipe" ? { ...recipe, fotos } : page);
    });
    const p = await openPage(
      { plugins: [fileURLToPath(new URL("../", import.meta.url))], as: owner, viewport: DESKTOP },
      ctx,
    );
    const b = p.browser;
    try {
      await p.open("/");
      const tile = '[data-app-tile="jgordijn.receptenboek.tile"]';
      await b.wait(`document.querySelector('${tile}')`);
      await b.click(tile);
      await b.wait(`document.querySelector('[data-providers-start]')`);
      await b.evaluate("window.open=()=>null;true");
      await b.click("[data-providers-start]");
      await b.wait(
        `document.querySelector('[data-providers-open], [data-providers-attempt=failed], [role=alert]')`,
      );
      const auth = new URL(
        await b.evaluate<string>(`document.querySelector('[data-providers-open]')?.href`),
      );
      assert.equal(auth.origin, api);
      assert.equal(clientName, "Pi Roam");
      assert.equal(auth.searchParams.get("code_challenge_method"), "S256");
      assert.equal(auth.searchParams.get("scope"), "recepten");
      assert.equal(auth.searchParams.get("redirect_uri"), redirect);
      assert.equal(new URL(redirect).origin, p.origin);
      const cb = new URL(redirect);
      cb.searchParams.set("code", "one-time-code");
      cb.searchParams.set("iss", api);
      cb.searchParams.set("state", "other");
      assert.equal((await send(cb)).status, 400);
      cb.searchParams.set("state", auth.searchParams.get("state")!);
      assert.equal((await send(cb)).status, 200);
      assert.equal((await send(cb)).status, 400);
      await b.wait(
        `document.body.innerText.includes('Tomatensoep') || document.querySelector('[data-providers-attempt=failed], [role=alert]')`,
      );
      assert.equal(
        createHash("sha256").update(verifier).digest("base64url"),
        auth.searchParams.get("code_challenge"),
      );
      assert.deepEqual(grants, ["authorization_code", "refresh_token"]);
      assert.equal(headers[0], `Bearer ${key}`);
      await b.wait(`document.querySelector('button:has(strong) img')?.naturalWidth > 0`);
      assert.deepEqual(downloads, [fotos[1]!.url]);
      await b.click("button[aria-pressed=false]");
      await b.wait(
        `document.querySelector('button[aria-pressed=true]') && document.body.innerText.includes('Tomatensoep')`,
      );
      await b.click("button:has(strong)");
      await b.wait(`document.body.innerText.includes('500 g tomaten')`);
      await b.wait(`document.querySelector('button img[alt="Het gerecht"]')?.naturalWidth > 0`);
      assert.equal(downloads.length, 1);
      await b.click('[aria-label="Volgende foto"]');
      await b.wait(`document.querySelector('button img[alt="Receptkaartje"]')?.naturalWidth > 0`);
      assert.deepEqual(downloads, [fotos[1]!.url, fotos[0]!.url]);
      await b.click('[aria-label="Foto vergroten"]');
      await b.wait(`document.querySelector('dialog[open] img')?.naturalWidth > 0`);
      await b.click("dialog[open] button");
      await b.click('[aria-label="Meer porties"]');
      await b.wait(`document.body.innerText.includes('750 g tomaten')`);
      const shop = 'article section a[href$="/boodschappen"]';
      assert.equal(
        await b.evaluate(`document.querySelector('${shop}').href`),
        `https://book.example.org/#/recept/${recipe.id}/boodschappen`,
      );
      assert.equal(await b.evaluate(`document.querySelector('${shop}').target`), "_blank");
      await b.size(PHONE);
      await b.wait(`document.body.innerText.includes('het aantal in op 3.')`);
      // Intercept the click before leaving the fixture. The real shopping page
      // handles ingredient selection and explicit confirmation, not the plugin.
      await b.evaluate(`document.querySelector('${shop}').addEventListener('click', event => {
        event.preventDefault(); event.currentTarget.dataset.opened = 'yes';
      }, {once: true})`);
      await b.click(shop);
      assert.equal(await b.evaluate(`document.querySelector('${shop}').dataset.opened`), "yes");
      assert.equal(logs.length, 0);
      await b.click('[aria-label="4 van 5 sterren"]');
      await b.click("form:has(textarea) button:not([type=button])");
      await b.wait(`document.body.innerText.includes('Kookbeurt opgeslagen')`);
      assert.deepEqual(logs, [{ recipeId: recipe.id, stars: 4, notes: "", adjustments: "" }]);
      await p.open("/?app=jgordijn.receptenboek.app");
      await b.wait(`document.body.innerText.includes('Tomatensoep')`);
      await b.click("div[lang=nl] header button");
      await b.wait(`document.body.innerText.includes('Ontkoppelen')`);
      await b.click("div[lang=nl] section > div:last-child > button:last-child");
      await b.wait(`document.body.innerText.includes('Koppel je gezinsboek')`);
      assert.equal(grants.length, 2);
      assert.ok(headers.every((h) => h === `Bearer ${key}`));
      await b.leave();
      assert.deepEqual(b.errors, []);
      assert.deepEqual(p.server.errors, []);
    } catch (e) {
      console.error(
        await b.evaluate("document.body.innerText.slice(0,500)"),
        b.errors,
        p.server.errors,
      );
      throw e;
    } finally {
      await p.close(ctx);
    }
  },
);
