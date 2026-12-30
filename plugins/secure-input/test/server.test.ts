import assert from "node:assert/strict";
import { it } from "node:test";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import { kindServer } from "@earendil-works/pi-roam/v1/testing";
import { Request } from "../contract.ts";
import { secure } from "../plugin.ts";
import server from "../server.ts";
import { destination, check } from "../delivery.ts";
it("blocks ambiguous destinations and header injection", () => {
  for (const bad of [
    "http://example.org",
    "https://a.com@b.com",
    "https://example.org/?key=x",
    "https://example.org/\n",
    "https://example.org/#a",
    "https://example.org/\\",
  ])
    assert.throws(() => destination(bad, ""));
  assert.throws(() => destination("https://example.org", "foo:bar"));
  assert.throws(() =>
    check(
      { url: "https://example.org", username: "" },
      new TextEncoder().encode("x\r\ny"),
    ),
  );
});
it("viewer sees only request metadata", async () => {
  const k = await kindServer(
    { name: secure.name, root: import.meta.dirname + "/..", server },
    Request,
    context,
  );
  try {
    const ann = await k.person("Ann");
    const id = await k.thingIn(k.pi, "test", {
      url: "https://example.org",
      username: "",
    });
    await k.role(k.pi, id, { kind: "person", person: ann.person }, "viewer");
    await k.holding(ann, k.pi, id, async (ref) => {
      assert.equal(ref.approve, undefined);
      assert.equal(ref.forget, undefined);
      assert.equal(ref.reveal, undefined);
      assert.equal(ref.replaceSecret, undefined);
      assert.deepEqual(ref.info!.value, {
        target: { url: "https://example.org/", username: "" },
        status: "Wacht op toestemming",
        saved: false,
      });
    });
  } finally {
    await k.close();
  }
});

import { deliverCredential } from "../delivery.ts";
import { LOCAL_TEST } from "../contract.ts";
it("local test never uses HTTPS and returns only a fixed receipt", async () => {
  const target = { url: LOCAL_TEST, username: "demo" };
  const bytes = new TextEncoder().encode("dummy\nnot a valid HTTP credential");
  assert.equal(
    await deliverCredential(target, bytes, false),
    "Lokale test voltooid",
  );
  assert.equal(
    await deliverCredential(target, bytes, true),
    "Kluis gecontroleerd",
  );
  await assert.rejects(
    deliverCredential({ ...target, url: "https://example.org/" }, bytes, false),
  );
});

it("a non-owner editor cannot reveal or replace credentials", async () => {
  const k = await kindServer(
    { name: secure.name, root: import.meta.dirname + "/..", server },
    Request,
    context,
  );
  try {
    const editor = await k.person("Editor");
    const id = await k.thingIn(k.pi, "demo", {
      url: LOCAL_TEST,
      username: "demo",
    });
    await k.holding(editor, k.pi, id, async (ref, ctx) => {
      assert.ok(ref.reveal && ref.replaceSecret);
      await assert.rejects(ref.reveal({}, ctx));
      await assert.rejects(ref.replaceSecret({ value: "dummy" }, ctx));
    });
  } finally {
    await k.close();
  }
});
