import { readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { defineFacet } from "@earendil-works/pi-roam/v1";
import { thingServer } from "@earendil-works/pi-roam/v1/server";
import { Trips, type Save, type Result } from "./contract.ts";

async function call(input?: Save): Promise<Result> {
  const config = join(homedir(), ".config", "kia-trip-admin");
  const base = new URL(
    (await readFile(join(config, "roam.url"), "utf8")).trim(),
  );
  if (
    base.protocol !== "https:" ||
    !base.hostname.endsWith(".ts.net") ||
    base.username ||
    base.password ||
    base.search ||
    base.hash
  ) {
    throw new Error("Expected a Tailscale Serve HTTPS URL");
  }
  const token = (await readFile(join(config, "roam.token"), "utf8")).trim();
  const endpoint = input ? "classify" : "pending";
  base.pathname = `${base.pathname.replace(/\/+$/, "")}/v1/${endpoint}`;
  const response = await fetch(base, {
    method: input ? "POST" : "GET",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: input ? JSON.stringify(input) : undefined,
    redirect: "error",
    signal: AbortSignal.timeout(12000),
  });
  if (!response.ok && response.status !== 409)
    throw new Error("Trip service unavailable");
  return (await response.json()) as Result;
}
export default defineFacet((host) => {
  thingServer(host, Trips, {
    implement: () => ({ list: () => call(), save: (input) => call(input) }),
  });
});
