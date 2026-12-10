// Client-side encryption for synced records, so the server only ever stores ciphertext.
// Key = PBKDF2(recovery secret, salt = shop id). Losing the recovery code means data on the
// server cannot be decrypted by anyone, which is the point.

const enc = new TextEncoder();
const dec = new TextDecoder();

const b64 = (buf: ArrayBuffer | Uint8Array) => {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
};
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export async function deriveKey(recoveryCode: string): Promise<CryptoKey> {
  const code = recoveryCode.trim().toLowerCase().replace(/\s/g, "");
  const shopId = code.split("-")[0];
  const secret = code.slice(shopId.length + 1).toUpperCase();
  const base = await crypto.subtle.importKey("raw", enc.encode(secret), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt: enc.encode(`dukaan:${shopId}`), iterations: 100_000, hash: "SHA-256" },
    base,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
}

export async function encryptJson(key: CryptoKey, value: unknown): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, enc.encode(JSON.stringify(value)));
  return `v1.${b64(iv)}.${b64(ct)}`;
}

export async function decryptJson<T = unknown>(key: CryptoKey, payload: string): Promise<T> {
  const [v, iv, ct] = payload.split(".");
  if (v !== "v1") throw new Error("unknown payload version");
  const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(iv) }, key, unb64(ct));
  return JSON.parse(dec.decode(pt)) as T;
}
