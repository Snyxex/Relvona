import { Router } from "express";
import { AuthService } from "../services/authService.js";
import { InvitationService } from "../services/invitationService.js";
import { authenticate, AuthRequest } from "../middleware/auth.js";
import { db } from "../db/index.js";
import { authSessions, users, organizationMembers, organizations } from "../db/schema.js";
import { and, desc, eq, gt, ne } from "drizzle-orm";
import { createRateLimiter } from "../middleware/security.js";
import { ProfileAvatarService } from "../services/profileAvatarService.js";
import { requirePlainObject, sendInternalError } from "../utils/httpErrors.js";
import { normalizeUserTheme } from "../services/userThemeService.js";
import { isBootstrapTokenAuthorized } from "../auth/bootstrapGuard.js";
import { requireScreenedNewPassword } from "../auth/password.js";
import { getSession, serializeSessionSummary } from "../auth/session.js";

const router = Router();

router.get("/bootstrap-status", async (_req, res) => res.json({ required: await AuthService.platformBootstrapRequired() }));
const KNOWN_INVITATION_ERRORS = new Set([
  "INVITATION_INVALID",
  "INVITATION_TENANT_MISMATCH",
  "INVITATION_REVOKED",
  "INVITATION_ALREADY_ACCEPTED",
  "INVITATION_EXPIRED",
  "ORGANIZATION_SUSPENDED",
  "INVITATIONS_DISABLED",
  "INVITATION_EMAIL_MISMATCH",
  "INVALID_INVITATION_ACCEPTANCE",
  "LOGIN_REQUIRED",
  "MEMBERSHIP_ALREADY_EXISTS",
  "COMPROMISED_PASSWORD",
  "INVALID_PASSWORD_POLICY",
]);

router.post("/setup/platform-admin", createRateLimiter({ keyPrefix: "platform-bootstrap", limit: 5, windowMs: 60 * 60_000, keyGenerator: req => req.ip }), async (req, res) => {
  if (!isBootstrapTokenAuthorized(req.get("x-platform-bootstrap-token"))) return res.status(403).json({ error: "PLATFORM_BOOTSTRAP_NOT_AUTHORIZED" });
  const body = requirePlainObject(req.body);
  if (!body) return res.status(400).json({ error: "Invalid setup data" });
  const { name, email, password, passwordConfirmation, organizationName } = body;
  if (typeof name !== "string" || name.trim().length < 2 || name.length > 100 || typeof organizationName !== "string" || organizationName.trim().length < 2 || organizationName.length > 120 || typeof email !== "string" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || typeof password !== "string" || [...password].length < 15 || [...password].length > 128 || password !== passwordConfirmation) return res.status(400).json({ error: "Invalid setup data" });
  try {
    await requireScreenedNewPassword(password, { email, name });
    return res.status(201).json(await AuthService.bootstrapPlatformAdmin({ name, email, password, organizationName }));
  } catch (error) {
    if ((error as Error).message === "COMPROMISED_PASSWORD") {
      return res.status(400).json({ error: "COMPROMISED_PASSWORD" });
    }
    if ((error as Error).message === "INVALID_PASSWORD_POLICY") {
      return res.status(400).json({ error: "INVALID_PASSWORD_POLICY" });
    }
    if ((error as Error).message === "PLATFORM_ADMIN_ALREADY_EXISTS") {
      return res.status(409).json({ error: "Die Ersteinrichtung wurde bereits abgeschlossen.", code: "PLATFORM_ADMIN_ALREADY_EXISTS" });
    }
    return sendInternalError(req, res, error, {
      code: "PLATFORM_BOOTSTRAP_FAILED",
      message: "Die Einrichtung konnte nicht abgeschlossen werden. Bitte versuchen Sie es erneut.",
    });
  }
});

router.post("/register", (_req, res) => res.status(403).json({ error: "PUBLIC_REGISTRATION_DISABLED" }));
router.get("/invitations/:token", createRateLimiter({ keyPrefix: "invite-lookup", limit: 20, windowMs: 60_000 }), async (req, res) => {
  try {
    const invite = await InvitationService.getActive(req.params.token);
    return res.json({ email: invite.email, role: invite.role, expiresAt: invite.expiresAt });
  } catch {
    return res.status(400).json({ error: "INVITATION_INVALID" });
  }
});
router.post("/invitations/:token/accept", createRateLimiter({ keyPrefix: "invite-accept", limit: 10, windowMs: 15 * 60_000 }), async (req, res) => {
  try {
    const body = requirePlainObject(req.body);
    if (!body) return res.status(400).json({ error: "Invalid invitation acceptance" });
    const invite = await InvitationService.getActive(req.params.token);
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const password = body.password;
    if (name.length < 2 || name.length > 100 || typeof password !== "string" || [...password].length < 15 || [...password].length > 128) return res.status(400).json({ error: "Invalid invitation acceptance" });
    await requireScreenedNewPassword(password, { email: invite.email, name });
    const result = await InvitationService.accept(req.params.token, { email: invite.email }, { name, password });
    return res.status(201).json(result);
  } catch (error) {
    const code = error instanceof Error ? error.message : "";
    if (KNOWN_INVITATION_ERRORS.has(code)) {
      return res.status(code === "LOGIN_REQUIRED" ? 409 : 400).json({ error: code });
    }
    return sendInternalError(req, res, error, { code: "INVITATION_ACCEPT_FAILED", message: "Unable to accept invitation" });
  }
});
router.post("/invitations/:token/accept-existing", authenticate, async (req: AuthRequest, res) => {
  try {
    await InvitationService.accept(req.params.token, { id: req.user!.id, email: req.user!.email });
    return res.status(204).end();
  } catch (error) {
    const code = error instanceof Error ? error.message : "";
    if (KNOWN_INVITATION_ERRORS.has(code)) {
      return res.status(400).json({ error: code });
    }
    return sendInternalError(req, res, error, { code: "INVITATION_ACCEPT_FAILED", message: "Unable to accept invitation" });
  }
});

router.get("/entra/:organizationId/start", createRateLimiter({ keyPrefix: "entra-start", limit: 20, windowMs: 15 * 60_000 }), (req, res) => {
  if (!/^[0-9a-f-]{36}$/i.test(req.params.organizationId)) return res.status(400).json({ error: "Invalid organization" });
  return res.redirect(307, `/api/auth/entra/${encodeURIComponent(req.params.organizationId)}/start`);
});
router.get("/entra/callback", (_req, res) => res.status(410).json({ error: "SSO_CALLBACK_MOVED", callback: "/api/auth/entra/callback" }));

// Profile endpoints must never accept a caller-supplied target identity.
// Authentication always binds these actions to the verified session user.
function rejectProfileIdentityOverride(req: AuthRequest, res: import("express").Response, next: import("express").NextFunction) {
  const forbidden = ["id", "userId", "user_id", "accountId", "account_id"];
  for (const key of forbidden) {
    if (Object.prototype.hasOwnProperty.call(req.query, key) ||
        (req.body && typeof req.body === "object" && Object.prototype.hasOwnProperty.call(req.body, key))) {
      return res.status(400).json({ error: "PROFILE_ID_OVERRIDE_NOT_ALLOWED" });
    }
  }
  return next();
}
router.use("/me", authenticate, rejectProfileIdentityOverride);

router.get("/me", authenticate, async (req: AuthRequest, res) => res.json({ user: req.user }));

router.get("/me/sessions", authenticate, async (req: AuthRequest, res) => {
  const current = await getSession(req);
  const currentSessionId = current?.session?.id ?? null;
  const rows = await db.select({
    id: authSessions.id,
    ipAddress: authSessions.ipAddress,
    userAgent: authSessions.userAgent,
    createdAt: authSessions.createdAt,
    updatedAt: authSessions.updatedAt,
    expiresAt: authSessions.expiresAt,
  }).from(authSessions)
    .where(and(eq(authSessions.userId, req.user!.id), gt(authSessions.expiresAt, new Date())))
    .orderBy(desc(authSessions.createdAt))
    .limit(50);
  return res.json(rows.map((row) => serializeSessionSummary(row, currentSessionId)));
});

router.delete("/me/sessions/:sessionId", authenticate, createRateLimiter({ keyPrefix: "session-revoke", limit: 30, windowMs: 15 * 60_000 }), async (req: AuthRequest, res) => {
  const sessionId = typeof req.params.sessionId === "string" ? req.params.sessionId.trim() : "";
  if (!sessionId || sessionId.length > 128) return res.status(400).json({ error: "INVALID_SESSION_ID" });
  const deleted = await db.delete(authSessions)
    .where(and(eq(authSessions.id, sessionId), eq(authSessions.userId, req.user!.id)))
    .returning({ id: authSessions.id });
  if (deleted.length === 0) return res.status(404).json({ error: "SESSION_NOT_FOUND" });
  return res.status(204).end();
});

router.post("/me/sessions/revoke-others", authenticate, createRateLimiter({ keyPrefix: "session-revoke-others", limit: 15, windowMs: 15 * 60_000 }), async (req: AuthRequest, res) => {
  const current = await getSession(req);
  const currentSessionId = current?.session?.id;
  if (!currentSessionId) return res.status(401).json({ error: "Authentication required" });
  const deleted = await db.delete(authSessions)
    .where(and(eq(authSessions.userId, req.user!.id), ne(authSessions.id, currentSessionId)))
    .returning({ id: authSessions.id });
  return res.json({ revokedCount: deleted.length });
});

router.get("/organizations", authenticate, async (req: AuthRequest, res) => {
  const memberships = await db.select({ id: organizations.id, name: organizations.name, slug: organizations.slug, role: organizationMembers.role, organizationStatus: organizations.status, membershipStatus: organizationMembers.status }).from(organizationMembers).innerJoin(organizations, eq(organizations.id, organizationMembers.organizationId)).where(eq(organizationMembers.userId, req.user!.id));
  return res.json(memberships.filter((membership) => membership.organizationStatus === "active" && membership.membershipStatus === "active").map(({ organizationStatus, membershipStatus, ...membership }) => membership));
});

router.post("/me/avatar/intent", authenticate, createRateLimiter({ keyPrefix: "profile-avatar-intent", limit: 20, windowMs: 15 * 60_000 }), async (req: AuthRequest, res) => {
  try {
    const { mimeType, size } = req.body || {};
    if (typeof mimeType !== "string" || !Number.isInteger(size)) return res.status(400).json({ error: "AVATAR_INVALID" });
    return res.status(201).json(await ProfileAvatarService.createUploadIntent(req.user!.id, mimeType, size));
  } catch (error) {
    const code = (error as Error).message;
    return res.status(code === "AVATAR_INVALID" ? 400 : 503).json({ error: code === "AVATAR_INVALID" ? code : "AVATAR_STORAGE_UNAVAILABLE" });
  }
});

router.post("/me/avatar/:objectId/finalize", authenticate, createRateLimiter({ keyPrefix: "profile-avatar-finalize", limit: 30, windowMs: 15 * 60_000 }), async (req: AuthRequest, res) => {
  try {
    return res.json(await ProfileAvatarService.finalize(req.user!.id, req.params.objectId));
  } catch (error) {
    const code = (error as Error).message;
    if (code === "AVATAR_UPLOAD_EXPIRED") return res.status(410).json({ error: code });
    if (code === "AVATAR_INVALID") return res.status(400).json({ error: code });
    return res.status(503).json({ error: "AVATAR_STORAGE_UNAVAILABLE" });
  }
});

router.delete("/me/avatar", authenticate, createRateLimiter({ keyPrefix: "profile-avatar-delete", limit: 20, windowMs: 15 * 60_000 }), async (req: AuthRequest, res) => {
  try {
    await ProfileAvatarService.remove(req.user!.id);
    return res.status(204).end();
  } catch {
    return res.status(503).json({ error: "AVATAR_STORAGE_UNAVAILABLE" });
  }
});

router.patch("/me/preferences", authenticate, async (req: AuthRequest, res) => {
  const { preferredLanguage, name, avatarUrl, themePreferences } = req.body || {};
  if (preferredLanguage !== undefined && !['de', 'en', 'es', 'fr'].includes(preferredLanguage)) return res.status(400).json({ error: "Unsupported preferred language" });
  if (name !== undefined && (typeof name !== "string" || name.trim().length < 2 || name.trim().length > 100)) return res.status(400).json({ error: "Name must contain between 2 and 100 characters" });
  const validAvatar = avatarUrl === undefined || avatarUrl === null || (typeof avatarUrl === "string" && avatarUrl.length <= 2048 && /^https:\/\//.test(avatarUrl));
  if (!validAvatar) return res.status(400).json({ error: "Profile image must be uploaded using the avatar upload endpoint" });
  const [currentUser] = themePreferences === undefined ? [] : await db.select({ themePreferences: users.themePreferences }).from(users).where(eq(users.id, req.user!.id)).limit(1);
  const normalizedTheme = themePreferences === undefined ? undefined : normalizeUserTheme(themePreferences, currentUser?.themePreferences);
  if (themePreferences !== undefined && !normalizedTheme) return res.status(400).json({ error: "Ungültige Theme-Einstellungen." });

  let nextAvatar: string | null | undefined = undefined;
  if (avatarUrl === null) {
    await ProfileAvatarService.remove(req.user!.id);
    nextAvatar = null;
  } else if (typeof avatarUrl === "string") {
    nextAvatar = avatarUrl;
  }

  const [user] = await db.update(users).set({ preferredLanguage: preferredLanguage ?? undefined, name: typeof name === "string" ? name.trim() : undefined, avatarUrl: nextAvatar, themePreferences: normalizedTheme ?? undefined, updatedAt: new Date() }).where(eq(users.id, req.user!.id)).returning();
  return res.json({ id: user.id, name: user.name, email: user.email, avatarUrl: await ProfileAvatarService.resolvePublicUrl(user.avatarUrl), preferredLanguage: user.preferredLanguage, themePreferences: user.themePreferences, twoFactorEnabled: user.twoFactorEnabled, twoFactorPolicy: req.user!.twoFactorPolicy, isPlatformAdmin: req.user!.isPlatformAdmin, systemRole: req.user!.systemRole });
});

export default router;
