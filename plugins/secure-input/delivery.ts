import { request } from "node:https";
export function destination(url: string, username: string) {
  if (
    !/^https:\/\/[a-zA-Z0-9.-]+(:[0-9]+)?(\/[a-zA-Z0-9._~/-]*)?$/.test(url) ||
    !/^[a-zA-Z0-9_.@+-]*$/.test(username)
  )
    throw Error();
  const u = new URL(url);
  if (
    !u.hostname.includes(".") ||
    u.hostname.endsWith(".") ||
    u.hostname.startsWith(".")
  )
    throw Error();
  return u.href;
}
export function check(
  target: { url: string; username: string },
  bytes: Uint8Array,
) {
  const url = destination(target.url, target.username);
  const password = Buffer.from(bytes).toString();
  if (
    !password ||
    /[\x00-\x1f\x7f]/.test(password) ||
    (!target.username && !/^[a-zA-Z0-9._~+/=-]+$/.test(password))
  )
    throw Error();
  const authorization = target.username
    ? "Basic " +
      Buffer.from(target.username + ":" + password).toString("base64")
    : "Bearer " + password;
  return new Promise<string>((resolve) => {
    const req = request(
      url,
      {
        method: "GET",
        agent: false,
        rejectUnauthorized: true,
        headers: { authorization },
        signal: AbortSignal.timeout(15000),
      },
      (res) => {
        resolve("HTTP " + res.statusCode);
        res.destroy();
      },
    );
    req.on("error", () => resolve("Verbinding mislukt"));
    req.end();
  });
}

import { LOCAL_TEST } from "./contract.ts";
export async function deliverCredential(
  target: { url: string; username: string },
  bytes: Uint8Array,
  reuse: boolean,
) {
  if (target.url === LOCAL_TEST) {
    if (!bytes.length) throw Error();
    return reuse ? "Kluis gecontroleerd" : "Lokale test voltooid";
  }
  return check(target, bytes);
}
