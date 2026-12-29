import assert from "node:assert/strict";
import { it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT } from "@earendil-works/pi-roam/v1";
import { kindServer } from "@earendil-works/pi-roam/v1/testing";
import { Trips } from "../contract.ts";
import { kia } from "../plugin.ts";
import server from "../server.ts";

it("restricts trip access to admins by default", async () => {
  const root = fileURLToPath(new URL("../", import.meta.url));
  const k = await kindServer(
    { name: kia.name, root, server },
    Trips,
    BACKGROUND_CONTEXT,
  );
  try {
    const user = await k.person("Editor");
    const id = await k.thingIn(k.pi);
    await assert.rejects(k.granted(user, k.pi, id), { code: "forbidden" });
    await k.role(k.pi, id, { kind: "person", person: user.person }, "admin");
    assert.deepEqual(await k.granted(user, k.pi, id), [
      "list",
      "review",
      "save",
    ]);
  } finally {
    await k.close();
  }
});
