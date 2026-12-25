import { betterAuth } from "better-auth";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { twoFactor } from "better-auth/plugins";
import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { db } from "../db/index.js";
import * as schema from "../db/schema.js";
import { verifiedDashboardOrigins } from "../services/dashboardDomainService.js";
import { hashPassword, requireScreenedNewPassword, verifyPassword } from "./password.js";
import { entraPlugin } from "./entraPlugin.js";
import { getTwoFactorPolicy } from "../services/platformSecurityService.js";

const configuredOrigins = (process.env.CORS_ORIGIN || "http://localhost:3000").split(",").map((origin) => origin.trim()).filter(Boolean);
const betterAuthSecret = process.env.BETTER_AUTH_SECRET;
if (process.env.NODE_ENV === "production" && (!betterAuthSecret || betterAuthSecret.length < 32)) throw new Error("BETTER_AUTH_SECRET must contain at least 32 characters in production");

export const auth = betterAuth({
  database: drizzleAdapter(db, { provider: "pg", schema: { ...schema, user: schema.users, session: schema.authSessions, account: schema.authAccounts, verification: schema.authVerifications, twoFactor: schema.authTwoFactors }, transaction: true }),
  secret: betterAuthSecret || "development-only-better-auth-secret-do-not-use-in-production",
  baseURL: process.env.BETTER_AUTH_URL || process.env.APP_PUBLIC_URL || "http://localhost:8080",
  trustedOrigins: async () => [...configuredOrigins, ...await verifiedDashboardOrigins()],
  user: { modelName: "users", fields: { emailVerified: "emailVerified", image: "avatarUrl" } },
  session: { modelName: "authSessions" },
  account: { modelName: "authAccounts" },
  verification: { modelName: "authVerifications" },
  emailAndPassword: {
    enabled: true, disableSignUp: true, minPasswordLength: 15, maxPasswordLength: 128,
    password: { hash: hashPassword, verify: async ({ hash, password }) => verifyPassword(hash, password) },
    revokeSessionsOnPasswordReset: true,
  },
  plugins: [
    twoFactor({ issuer: "Relvona", twoFactorTable: "twoFactor", allowPasswordless: true, accountLockout: { enabled: true, maxFailedAttempts: 8, durationSeconds: 900 } }),
    entraPlugin(),
  ],
  hooks: {
    before: createAuthMiddleware(async (context) => {
      if (context.path === "/two-factor/disable" && await getTwoFactorPolicy() === "required") {
        throw new APIError("FORBIDDEN", { code: "TWO_FACTOR_REQUIRED", message: "Zwei-Faktor-Authentifizierung ist auf dieser Plattform verpflichtend." });
      }
      if (["/change-password", "/reset-password", "/set-password", "/sign-up/email"].includes(context.path)) {
        const body = (context.body || {}) as Record<string, unknown>;
        const newPassword = body.newPassword ?? body.password;
        if (typeof newPassword === "string") {
          try {
            await requireScreenedNewPassword(newPassword, {
              email: typeof body.email === "string" ? body.email : undefined,
              name: typeof body.name === "string" ? body.name : undefined,
            });
          } catch (error) {
            const code = (error as Error).message;
            throw new APIError("BAD_REQUEST", {
              code,
              message: code === "COMPROMISED_PASSWORD"
                ? "Dieses Passwort wurde als unsicher oder kompromittiert erkannt. Bitte wählen Sie eine andere Passphrase."
                : "Das Passwort entspricht nicht der Passwort-Richtlinie (15–128 Zeichen).",
            });
          }
        }
      }
    }),
  },
  advanced: {
    cookiePrefix: "supportai",
    useSecureCookies: process.env.NODE_ENV === "production",
    defaultCookieAttributes: { sameSite: process.env.NODE_ENV === "production" ? "none" : "lax", secure: process.env.NODE_ENV === "production" },
  },
});
