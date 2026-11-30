/** Verifies Google Identity Services ID tokens (RS256 JWTs) with WebCrypto. Works in Workers and Node 20+. */

export interface GoogleUser {
  sub: string;
  email: string;
  name: string;
  picture: string;
  /** Google's email_verified claim. */
  emailVerified?: boolean;
}

export interface Jwk {
  kid: string;
  kty: string;
  n: string;
  e: string;
  alg?: string;
}

export type KeyFetcher = () => Promise<Jwk[]>;

const ISSUERS = new Set(["accounts.google.com", "https://accounts.google.com"]);
export const GOOGLE_CERTS = "https://www.googleapis.com/oauth2/v3/certs";

function b64urlToBytes(s: string): Uint8Array<ArrayBuffer> {
  const b64 = s.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(s.length / 4) * 4, "=");
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

const decodeJson = (part: string) => JSON.parse(new TextDecoder().decode(b64urlToBytes(part)));

let cachedKeys: { keys: Jwk[]; until: number } | null = null;

/** Fetches Google's signing keys, cached in memory for the isolate's lifetime (max 1 hour). */
export const fetchGoogleKeys: KeyFetcher = async () => {
  if (cachedKeys && cachedKeys.until > Date.now()) return cachedKeys.keys;
  const res = await fetch(GOOGLE_CERTS);
  if (!res.ok) throw new Error(`Google certs responded ${res.status}`);
  const { keys } = (await res.json()) as { keys: Jwk[] };
  cachedKeys = { keys, until: Date.now() + 3_600_000 };
  return keys;
};

export class AuthError extends Error {}

export async function verifyGoogleIdToken(
  token: string,
  clientId: string,
  getKeys: KeyFetcher = fetchGoogleKeys,
  nowSec = Math.floor(Date.now() / 1000),
  /** When set (redirect sign-in), the token must carry this nonce. */
  nonce?: string,
): Promise<GoogleUser> {
  const parts = token.split(".");
  if (parts.length !== 3) throw new AuthError("Malformed token");
  const [h, p, sig] = parts;

  let header: { alg?: string; kid?: string };
  let payload: Record<string, unknown>;
  try {
    header = decodeJson(h);
    payload = decodeJson(p);
  } catch {
    throw new AuthError("Malformed token");
  }
  if (header.alg !== "RS256" || !header.kid) throw new AuthError("Unsupported token");

  const jwk = (await getKeys()).find((k) => k.kid === header.kid);
  if (!jwk) throw new AuthError("Unknown signing key");

  const key = await crypto.subtle.importKey(
    "jwk",
    { kty: jwk.kty, n: jwk.n, e: jwk.e, alg: "RS256", ext: true },
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["verify"],
  );
  const ok = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, b64urlToBytes(sig), new TextEncoder().encode(`${h}.${p}`));
  if (!ok) throw new AuthError("Bad signature");

  if (!ISSUERS.has(String(payload.iss))) throw new AuthError("Wrong issuer");
  const aud = payload.aud;
  if (!(aud === clientId || (Array.isArray(aud) && aud.includes(clientId)))) throw new AuthError("Wrong audience");
  if (typeof payload.exp !== "number" || payload.exp < nowSec - 30) throw new AuthError("Token expired");
  if (typeof payload.sub !== "string" || !payload.sub) throw new AuthError("Missing subject");
  if (nonce !== undefined && payload.nonce !== nonce) throw new AuthError("Sign-in expired, please try again");

  return {
    sub: payload.sub,
    email: typeof payload.email === "string" ? payload.email : "",
    name: typeof payload.name === "string" ? payload.name : "",
    picture: typeof payload.picture === "string" ? payload.picture : "",
    emailVerified: payload.email_verified === true || payload.email_verified === "true",
  };
}
