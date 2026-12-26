// Playground share links: the program, its input and the names of the sample images it was given,
// packed into the address after #. Compressed with deflate-raw where the browser can
// (CompressionStream), then base64url.

/** `samples`: the names of the images of content/assets in the program's folder (none: left out). */
export type SharedProgram = { code: string; stdin: string; samples?: string[] };

const toBase64Url = (bytes: Uint8Array) => {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
const fromBase64Url = (text: string) => {
  const b = atob(text.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(b, (c) => c.charCodeAt(0));
};

/** The largest program a link carries, unpacked. A small link can unpack to far more, which would freeze the page. */
export const MAX_SHARED_BYTES = 1_000_000;

async function pipe(bytes: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  // Blob wants bytes backed by a plain ArrayBuffer.
  const out = new Blob([bytes as Uint8Array<ArrayBuffer>]).stream().pipeThrough(stream);
  return new Uint8Array(await new Response(out).arrayBuffer());
}

/** Unpacks deflate-raw bytes; throws as soon as there are more than `limit`. */
export async function inflate(bytes: Uint8Array, limit: number): Promise<Uint8Array> {
  const reader = new Blob([bytes as Uint8Array<ArrayBuffer>]).stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader();
  const parts: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > limit) {
      void reader.cancel().catch(() => {});
      throw new Error("too big");
    }
    parts.push(value);
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

/** The part after # for a share link: "code=<compressed>" or, without CompressionStream, "src=<plain>". Throws when the program is too big for one. */
export async function encodeShare(p: SharedProgram): Promise<string> {
  const json = new TextEncoder().encode(JSON.stringify({ c: p.code, i: p.stdin, ...(p.samples?.length ? { a: p.samples } : {}) }));
  if (json.length > MAX_SHARED_BYTES) throw new Error("too big");
  if (typeof CompressionStream !== "undefined") {
    try {
      return "code=" + toBase64Url(await pipe(json, new CompressionStream("deflate-raw")));
    } catch {
      /* fall through to the plain form */
    }
  }
  return "src=" + toBase64Url(json);
}

/** Reads a share link's hash, or null when it has none. Throws when the link is damaged. */
export async function decodeShare(hash: string): Promise<SharedProgram | null> {
  const m = /^#(code|src)=([A-Za-z0-9_-]+)$/.exec(hash);
  if (!m) return null;
  let bytes: Uint8Array = fromBase64Url(m[2]);
  if (m[1] === "code") bytes = await inflate(bytes, MAX_SHARED_BYTES);
  if (bytes.length > MAX_SHARED_BYTES) throw new Error("too big");
  const data = JSON.parse(new TextDecoder().decode(bytes));
  if (typeof data?.c !== "string") throw new Error("not a Java Arena program");
  const samples = Array.isArray(data.a) ? data.a.filter((x: unknown): x is string => typeof x === "string") : [];
  return { code: data.c, stdin: typeof data.i === "string" ? data.i : "", ...(samples.length ? { samples } : {}) };
}
