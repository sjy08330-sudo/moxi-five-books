import "server-only";

import { createHash, randomBytes, scrypt as scryptCallback, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { neon } from "@neondatabase/serverless";
import { cookies } from "next/headers";

export type AccessTier = "free" | "five" | "unlimited";
export type AccountUser = { id: string; name: string; accessTier: AccessTier };

const SESSION_COOKIE = "moxi_session";
const SESSION_SECONDS = 60 * 60 * 24 * 30;
const scrypt = promisify(scryptCallback);
let schemaPromise: Promise<void> | null = null;

function sqlClient() {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_NOT_CONFIGURED");
  return neon(process.env.DATABASE_URL);
}

export function hasAccountDatabase() {
  return Boolean(process.env.DATABASE_URL);
}

export async function ensureAccountSchema() {
  if (!hasAccountDatabase()) throw new Error("DATABASE_NOT_CONFIGURED");
  schemaPromise ??= (async () => {
    const sql = sqlClient();
    await sql.query(`CREATE TABLE IF NOT EXISTS app_users (
      id text PRIMARY KEY,
      username text NOT NULL,
      username_key text NOT NULL UNIQUE,
      password_hash text NOT NULL,
      access_tier text NOT NULL DEFAULT 'free' CHECK (access_tier IN ('free','five','unlimited')),
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now()
    )`);
    await sql.query(`CREATE TABLE IF NOT EXISTS app_sessions (
      id text PRIMARY KEY,
      user_id text NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
      token_hash text NOT NULL UNIQUE,
      expires_at timestamptz NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now()
    )`);
    await sql.query("CREATE INDEX IF NOT EXISTS app_sessions_user_idx ON app_sessions(user_id)");
    await sql.query("CREATE INDEX IF NOT EXISTS app_sessions_expiry_idx ON app_sessions(expires_at)");
    await sql.query(`CREATE TABLE IF NOT EXISTS daily_usage (
      user_id text NOT NULL,
      usage_date date NOT NULL,
      kind text NOT NULL,
      count integer NOT NULL DEFAULT 0,
      updated_at timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY(user_id,usage_date,kind)
    )`);
  })().catch((error) => { schemaPromise = null; throw error; });
  return schemaPromise;
}

function usernameKey(username: string) {
  return username.normalize("NFKC").trim().toLocaleLowerCase("zh-CN");
}

export function validateCredentials(username: string, password: string) {
  const cleanName = username.normalize("NFKC").trim();
  if (cleanName.length < 2 || cleanName.length > 24 || !/^[\p{L}\p{N}_-]+$/u.test(cleanName)) {
    throw new Error("用户名需为 2–24 个中文、字母、数字、下划线或短横线。");
  }
  if (password.length < 6 || password.length > 72) throw new Error("密码需为 6–72 位。");
  return { username: cleanName, key: usernameKey(cleanName) };
}

export async function hashPassword(password: string) {
  const salt = randomBytes(16);
  const derived = await scrypt(password, salt, 64) as Buffer;
  return `scrypt$${salt.toString("base64url")}$${derived.toString("base64url")}`;
}

export async function verifyPassword(password: string, stored: string) {
  const [algorithm, saltText, hashText] = stored.split("$");
  if (algorithm !== "scrypt" || !saltText || !hashText) return false;
  const expected = Buffer.from(hashText, "base64url");
  const actual = await scrypt(password, Buffer.from(saltText, "base64url"), expected.length) as Buffer;
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

function tokenDigest(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

async function createSession(userId: string) {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_SECONDS * 1000);
  const sql = sqlClient();
  await sql.query(
    "INSERT INTO app_sessions(id,user_id,token_hash,expires_at) VALUES($1,$2,$3,$4)",
    [crypto.randomUUID(), userId, tokenDigest(token), expiresAt.toISOString()],
  );
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_SECONDS,
    priority: "high",
  });
}

export async function registerAccount(username: string, password: string) {
  await ensureAccountSchema();
  const identity = validateCredentials(username, password);
  const sql = sqlClient();
  const id = crypto.randomUUID();
  try {
    await sql.query(
      "INSERT INTO app_users(id,username,username_key,password_hash) VALUES($1,$2,$3,$4)",
      [id, identity.username, identity.key, await hashPassword(password)],
    );
  } catch (error) {
    if (String(error).includes("app_users_username_key_key") || String(error).includes("duplicate key")) {
      throw new Error("这个用户名已经有人使用了。");
    }
    throw error;
  }
  await createSession(id);
  return { id, name: identity.username, accessTier: "free" as const };
}

export async function loginAccount(username: string, password: string) {
  await ensureAccountSchema();
  const identity = validateCredentials(username, password);
  const sql = sqlClient();
  const rows = await sql.query(
    "SELECT id,username,password_hash,access_tier FROM app_users WHERE username_key=$1 LIMIT 1",
    [identity.key],
  ) as Array<{ id: string; username: string; password_hash: string; access_tier: AccessTier }>;
  const row = rows[0];
  if (!row || !(await verifyPassword(password, row.password_hash))) throw new Error("用户名或密码不正确。");
  await createSession(row.id);
  return { id: row.id, name: row.username, accessTier: row.access_tier };
}

export async function logoutAccount() {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  if (token && hasAccountDatabase()) {
    await ensureAccountSchema();
    await sqlClient().query("DELETE FROM app_sessions WHERE token_hash=$1", [tokenDigest(token)]);
  }
  cookieStore.delete(SESSION_COOKIE);
}

export async function getCurrentUser(): Promise<AccountUser | null> {
  if (!hasAccountDatabase()) return null;
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  await ensureAccountSchema();
  const rows = await sqlClient().query(
    `SELECT u.id,u.username,u.access_tier
     FROM app_sessions s JOIN app_users u ON u.id=s.user_id
     WHERE s.token_hash=$1 AND s.expires_at > now() LIMIT 1`,
    [tokenDigest(token)],
  ) as Array<{ id: string; username: string; access_tier: AccessTier }>;
  const row = rows[0];
  return row ? { id: row.id, name: row.username, accessTier: row.access_tier } : null;
}

function unlockDigest(code: string) {
  return createHash("sha256").update(code.normalize("NFKC").trim()).digest("hex");
}

function safeDigestMatch(actual: string, expected?: string) {
  if (!expected || !/^[a-f0-9]{64}$/i.test(expected)) return false;
  const left = Buffer.from(actual, "hex");
  const right = Buffer.from(expected, "hex");
  return left.length === right.length && timingSafeEqual(left, right);
}

export async function applyUnlockCode(userId: string, code: string): Promise<AccessTier> {
  await ensureAccountSchema();
  const digest = unlockDigest(code);
  const tier: AccessTier | null = safeDigestMatch(digest, process.env.MOXI_UNLIMITED_UNLOCK_HASH)
    ? "unlimited"
    : safeDigestMatch(digest, process.env.MOXI_FIVE_UNLOCK_HASH) ? "five" : null;
  if (!tier) throw new Error("解锁密码不正确，请检查后重试。");
  await sqlClient().query("UPDATE app_users SET access_tier=$2,updated_at=now() WHERE id=$1", [userId, tier]);
  return tier;
}
