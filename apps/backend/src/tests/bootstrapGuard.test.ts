import assert from "node:assert/strict";
import { isBootstrapTokenAuthorized } from "../auth/bootstrapGuard.js";
import {
  isHibpCompromisedPassword,
  requireNewPasswordPolicy,
} from "../auth/password.js";

// Synthetic fixture only; no credential or externally issued token is used here.
const token = `bootstrap-test-only-${"a".repeat(40)}`;
assert.equal(isBootstrapTokenAuthorized(token, token, true), true);
assert.equal(isBootstrapTokenAuthorized(token.slice(0, -1) + "b", token, true), false);
assert.equal(isBootstrapTokenAuthorized(undefined, token, true), false);
assert.equal(isBootstrapTokenAuthorized(token, undefined, true), false, "production requires token configuration");
assert.equal(isBootstrapTokenAuthorized(token, "short", true), false);
assert.equal(isBootstrapTokenAuthorized("x".repeat(513), token, true), false);
assert.equal(isBootstrapTokenAuthorized(undefined, undefined, false), true, "local development is supported");
assert.equal(isBootstrapTokenAuthorized("wrong", token, false), false, "configured development token must be enforced");
assert.doesNotThrow(() => requireNewPasswordPolicy("amber-glacier-7429-violin-moss"));
assert.doesNotThrow(() => requireNewPasswordPolicy("kestrel-91-harbor-quartz-fern-88"));
assert.throws(() => requireNewPasswordPolicy("a".repeat(14)), /INVALID_PASSWORD_POLICY/);
assert.throws(() => requireNewPasswordPolicy("a".repeat(129)), /INVALID_PASSWORD_POLICY/);
assert.throws(() => requireNewPasswordPolicy(null), /INVALID_PASSWORD_POLICY/);

// Compromised-password screening (NIST SP 800-63B-4)
assert.throws(() => requireNewPasswordPolicy("a".repeat(15)), /COMPROMISED_PASSWORD/);
assert.throws(() => requireNewPasswordPolicy("123456789012345"), /COMPROMISED_PASSWORD/);
assert.throws(() => requireNewPasswordPolicy("correcthorsebatterystaple"), /COMPROMISED_PASSWORD/);
assert.throws(() => requireNewPasswordPolicy("my-relvona-passphrase-2026"), /COMPROMISED_PASSWORD/);
assert.throws(
  () => requireNewPasswordPolicy("alice-wonderland-passphrase", { email: "alice@example.com", name: "Alice" }),
  /COMPROMISED_PASSWORD/,
);

// Mock HIBP k-anonymity range check: verifies only 5-char SHA-1 prefix is sent
const observedUrls: string[] = [];
const mockFetch = (async (url: string | URL) => {
  const href = String(url);
  observedUrls.push(href);
  // SHA-1("amber-glacier-7429-violin-moss") is checked against synthetic response
  const suffix = "E3A1B2C3D4E5F60718293A4B5C6D7E8F9012345";
  return new Response(`${suffix}:42\r\n00000000000000000000000000000000000:0\r\n`, { status: 200 });
}) as typeof fetch;

async function run() {
  const notPwned = await isHibpCompromisedPassword("amber-glacier-7429-violin-moss", mockFetch);
  assert.equal(notPwned, false);
  assert.equal(observedUrls.length, 1);
  assert.match(observedUrls[0], /^https:\/\/api\.pwnedpasswords\.com\/range\/[0-9A-F]{5}$/);
  console.log("Platform bootstrap and password policy tests passed");
}

run().catch((error) => {
  console.error(error);
  process.exit(1);
});
