// Tests of the Playground's share links (src/lib/share.ts): a program comes back as it was, and a
// link that unpacks to far more than a program is refused before it fills the page.
// Run: npm run test:unit
import test from "node:test";
import assert from "node:assert/strict";
import { deflateRawSync } from "node:zlib";
import { MAX_SHARED_BYTES, decodeShare, encodeShare } from "../src/lib/share.ts";
import { TransferError, decodeTransfer } from "../src/lib/transfer.ts";

const link = (key, bytes) => `#${key}=${Buffer.from(bytes).toString("base64url")}`;

test("share links: a program, its input and its sample images come back as they were", async () => {
  const p = { code: 'public class Main {\r\n    // \u00e4 \u{1f600}\n}\n', stdin: "Ada\n", samples: ["duck.png"] };
  assert.deepEqual(await decodeShare("#" + (await encodeShare(p))), p);
  assert.deepEqual(await decodeShare(link("src", JSON.stringify({ c: "x", i: "" }))), { code: "x", stdin: "" });
  assert.equal(await decodeShare("#other"), null);
  await assert.rejects(decodeShare("#code=AAAA"));
});

test("share links: more than MAX_SHARED_BYTES is refused, packed or plain, and never made", async () => {
  const json = (n) => JSON.stringify({ c: "x".repeat(n), i: "" });
  const most = MAX_SHARED_BYTES - json(0).length;
  assert.equal((await decodeShare(link("code", deflateRawSync(json(most))))).code.length, most);
  await assert.rejects(decodeShare(link("code", deflateRawSync(json(most + 1)))), /too big/);
  await assert.rejects(decodeShare(link("code", deflateRawSync(json(60_000_000)))), /too big/);
  await assert.rejects(decodeShare(link("src", json(most + 1))), /too big/);
  await assert.rejects(encodeShare({ code: "x".repeat(MAX_SHARED_BYTES), stdin: "" }), /too big/);
});

test("transfer links: one that unpacks to more than a progress file may hold is refused as damaged", async () => {
  await assert.rejects(decodeTransfer(link("p", deflateRawSync(Buffer.alloc(50_000_001, 32)))), (e) => e instanceof TransferError && e.problem === "damaged");
});
