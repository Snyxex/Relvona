import { Router } from "express";
import { authenticate, type AuthRequest, requireRole, tenantContext } from "../middleware/auth.js";
import { createRateLimiter } from "../middleware/security.js";
import { AuditService } from "../services/auditService.js";
import { MailServerService, type MailServerInput } from "../services/mailServerService.js";
import { requirePlainObject, sendInternalError } from "../utils/httpErrors.js";

const router = Router();
const mailTestRateLimit = createRateLimiter({ keyPrefix: "mail-server-test", limit: 5, windowMs: 60_000 });

function ipOf(req: AuthRequest) {
  return req.ip || req.socket.remoteAddress || null;
}

function isKnownMailValidationError(message: string): boolean {
  return /^(Invalid mail server|Mail server|Ungültig|Eine gültige|Für SMTP|Für ein SMTP|Private\/internal mail server|DNS resolution failed)/i.test(message);
}

router.use(authenticate, tenantContext, requireRole(["owner", "admin"]));

router.get("/", async (req: AuthRequest, res) => {
  try {
    return res.json({ settings: await MailServerService.get(req.organization!.id) });
  } catch (error) {
    return sendInternalError(req, res, error, { code: "MAIL_SERVER_LOAD_FAILED", message: "Mailserver-Einstellungen konnten nicht geladen werden." });
  }
});

router.put("/", async (req: AuthRequest, res) => {
  try {
    const body = (requirePlainObject(req.body) || {}) as MailServerInput;
    if (body.enabled !== undefined && typeof body.enabled !== "boolean") return res.status(400).json({ error: "Aktiviert muss true oder false sein." });
    if (body.clearPassword !== undefined && typeof body.clearPassword !== "boolean") return res.status(400).json({ error: "Ungültige Passwortoption." });
    const settings = await MailServerService.save(req.organization!.id, body);
    await AuditService.logAction({
      organizationId: req.organization!.id,
      actorUserId: req.user!.id,
      action: "settings.mail_server.update",
      resourceType: "mail_server_settings",
      resourceId: settings.id,
      metadata: {
        enabled: settings.enabled,
        host: settings.host,
        port: settings.port,
        security: settings.security,
        passwordUpdated: typeof body.password === "string" && body.password.length > 0,
        passwordCleared: body.clearPassword === true,
      },
      ipAddress: ipOf(req),
    });
    return res.json({ settings });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (isKnownMailValidationError(message)) {
      return res.status(400).json({ error: message });
    }
    return sendInternalError(req, res, error, { code: "MAIL_SERVER_SAVE_FAILED", message: "Mailserver-Einstellungen konnten nicht gespeichert werden." });
  }
});

router.post("/test", mailTestRateLimit, async (req: AuthRequest, res) => {
  try {
    const body = (requirePlainObject(req.body) || {}) as MailServerInput;
    await MailServerService.verify(req.organization!.id, body);
    await AuditService.logAction({
      organizationId: req.organization!.id,
      actorUserId: req.user!.id,
      action: "settings.mail_server.test",
      resourceType: "mail_server_settings",
      metadata: { valid: true },
      ipAddress: ipOf(req),
    });
    return res.json({ valid: true });
  } catch {
    await AuditService.logAction({
      organizationId: req.organization!.id,
      actorUserId: req.user!.id,
      action: "settings.mail_server.test",
      resourceType: "mail_server_settings",
      metadata: { valid: false },
      ipAddress: ipOf(req),
    }).catch(() => undefined);
    return res.status(400).json({ valid: false, error: "Die Verbindung zum Mailserver konnte nicht hergestellt oder authentifiziert werden." });
  }
});

export default router;
