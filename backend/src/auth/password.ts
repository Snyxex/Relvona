import bcrypt from "bcryptjs";
import crypto from "node:crypto";

/**
 * The users.password_hash column is retained temporarily for a safe rolling
 * migration only. It must never contain a real credential after migration.
 */
export const LEGACY_PASSWORD_SENTINEL = "!better-auth-managed!";

export async function hashPassword(password: string) {
  return bcrypt.hash(password, 12);
}

export async function verifyPassword(hash: string, password: string) {
  return bcrypt.compare(password, hash);
}


/**
 * NIST SP 800-63B-4 minimum for password-only authentication. This applies to
 * newly created/changed credentials, not existing logins during migration.
 */
export const NEW_PASSWORD_MIN_LENGTH = 15;
export const NEW_PASSWORD_MAX_LENGTH = 128;

const COMPROMISED_PASSWORD_DENYLIST = new Set([
  "123456789012345",
  "1234567890123456",
  "012345678901234",
  "password1234567",
  "password12345678",
  "qwertyuiopasdfg",
  "qwerty123456789",
  "letmein12345678",
  "admin1234567890",
  "welcome12345678",
  "correcthorsebatterystaple",
  "iloveyou1234567",
  "passwort1234567",
  "relvona12345678",
]);

export interface PasswordPolicyContext {
  email?: string;
  name?: string;
}

function normalizeForScreening(value: string): string {
  return value.toLowerCase().replace(/[\s\-_.!@#$%^&*]+/g, "");
}

function isRepetitiveOrSequential(password: string): boolean {
  const uniqueChars = new Set([...password.toLowerCase()]);
  if (uniqueChars.size <= 2) return true;
  const lower = password.toLowerCase();
  const sequences = ["abcdefghijklmnopqrstuvwxyz", "01234567890", "qwertyuiopasdfghjklzxcvbnm"];
  for (const seq of sequences) {
    if (seq.includes(lower) || [...seq].reverse().join("").includes(lower)) return true;
  }
  return false;
}

export function isLocallyCompromisedPassword(password: string, context?: PasswordPolicyContext): boolean {
  const normalized = normalizeForScreening(password);
  if (COMPROMISED_PASSWORD_DENYLIST.has(normalized) || COMPROMISED_PASSWORD_DENYLIST.has(password.toLowerCase())) {
    return true;
  }
  if (isRepetitiveOrSequential(password)) return true;
  if (normalized.includes("relvona")) return true;
  if (context?.email) {
    const localPart = normalizeForScreening(context.email.split("@")[0] || "");
    if (localPart.length >= 4 && normalized.includes(localPart)) return true;
  }
  if (context?.name) {
    const normalizedName = normalizeForScreening(context.name);
    if (normalizedName.length >= 4 && normalized.includes(normalizedName)) return true;
  }
  return false;
}

export async function isHibpCompromisedPassword(
  password: string,
  fetchImpl: typeof fetch = fetch,
): Promise<boolean> {
  const sha1 = crypto.createHash("sha1").update(password, "utf8").digest("hex").toUpperCase();
  const prefix = sha1.slice(0, 5);
  const suffix = sha1.slice(5);
  const response = await fetchImpl(`https://api.pwnedpasswords.com/range/${prefix}`, {
    headers: { "Add-Padding": "true" },
    signal: AbortSignal.timeout(3_000),
  });
  if (!response.ok) throw new Error(`HIBP_UNAVAILABLE_${response.status}`);
  const body = await response.text();
  for (const line of body.split(/\r?\n/)) {
    const [hashSuffix, countStr] = line.split(":");
    if (hashSuffix?.trim().toUpperCase() === suffix && Number.parseInt(countStr || "0", 10) > 0) {
      return true;
    }
  }
  return false;
}

export function requireNewPasswordPolicy(password: unknown, context?: PasswordPolicyContext): asserts password is string {
  if (typeof password !== "string" ||
      [...password].length < NEW_PASSWORD_MIN_LENGTH ||
      [...password].length > NEW_PASSWORD_MAX_LENGTH || password.length > NEW_PASSWORD_MAX_LENGTH) {
    throw new Error("INVALID_PASSWORD_POLICY");
  }
  if (isLocallyCompromisedPassword(password, context)) {
    throw new Error("COMPROMISED_PASSWORD");
  }
}

export async function requireScreenedNewPassword(
  password: unknown,
  context?: PasswordPolicyContext,
): Promise<string> {
  requireNewPasswordPolicy(password, context);
  if (process.env.COMPROMISED_PASSWORD_HIBP_ENABLED === "true") {
    try {
      if (await isHibpCompromisedPassword(password)) {
        throw new Error("COMPROMISED_PASSWORD");
      }
    } catch (error) {
      if ((error as Error).message === "COMPROMISED_PASSWORD") throw error;
      if (process.env.COMPROMISED_PASSWORD_HIBP_FAIL_CLOSED === "true") {
        throw new Error("PASSWORD_SCREENING_UNAVAILABLE");
      }
    }
  }
  return password;
}
