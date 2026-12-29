import { Router } from "express";
import { authenticate, tenantContext, requireRole, AuthRequest } from "../middleware/auth.js";
import { db } from "../db/index.js";
import { assistants } from "../db/schema.js";
import { eq, and } from "drizzle-orm";
import { encryptSecret } from "../utils/crypto.js";
import crypto from "crypto";
import { IngestionService } from "../services/ingestionService.js";
import { OutboundUrlPolicy } from "../services/outboundUrlPolicy.js";
import { AssistantVersionService } from "../services/assistantVersionService.js";
import { PublicRequestError, requirePlainObject, sendInternalError, sendPublicError } from "../utils/httpErrors.js";

const newWidgetApiKey = () => `wpk_${crypto.randomBytes(24).toString("base64url")}`;
const invalid = (message: string, code = "INVALID_ASSISTANT_CONFIGURATION") => new PublicRequestError(message, 400, code);

function normalizeProviderBaseUrl(provider: unknown, value: unknown): string | undefined {
  if (value === undefined) return undefined;
  if (value === null) return "";
  if (typeof value !== "string") throw invalid("Provider base URL must be a string");
  const trimmed = value.trim();
  if (!trimmed) return "";
  if (provider !== "local") throw invalid("Custom base URLs are supported only for the local provider");
  try { return OutboundUrlPolicy.normalizeLocalAiBaseUrl(trimmed); }
  catch { throw invalid("Local provider base URL is not allowed by the deployment network policy", "LOCAL_PROVIDER_URL_BLOCKED"); }
}

function validateEmbeddingConfiguration(provider: unknown, model: unknown, baseUrl: unknown) {
  if (provider !== undefined && provider !== IngestionService.embeddingProvider) throw invalid(`Knowledge embeddings currently support only '${IngestionService.embeddingProvider}'`);
  if (model !== undefined && model !== null && model !== "" && model !== IngestionService.embeddingModel) throw invalid(`Knowledge embeddings currently require model '${IngestionService.embeddingModel}'`);
  if (baseUrl !== undefined && baseUrl !== null && String(baseUrl).trim()) throw invalid("Custom embedding base URLs are not supported by the shared knowledge index");
}

function normalizeWidgetOrigins(value: unknown): string[] {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > 20) throw invalid("widgetAllowedOrigins must contain at most 20 origins");
  return [...new Set(value.map((entry) => {
    if (typeof entry !== "string") throw invalid("Every widget origin must be a string");
    const url = new URL(entry.trim());
    if (!/^https?:$/.test(url.protocol) || url.origin !== entry.trim().replace(/\/$/, "")) throw invalid("Widget origins must be exact http(s) origins");
    return url.origin;
  }))];
}

function withoutSecrets(assistant: typeof assistants.$inferSelect) {
  const { apiKey, embeddingApiKey, modelProfiles, ...safe } = assistant;
  const publicProfiles = Array.isArray(modelProfiles) ? modelProfiles.map((profile: any) => ({ id: profile.id, label: profile.label, provider: profile.provider, modelName: profile.modelName, baseUrl: profile.baseUrl || "", apiKeyConfigured: Boolean(profile.apiKey) })) : [];
  return { ...safe, modelProfiles: publicProfiles, apiKeyConfigured: Boolean(apiKey), embeddingApiKeyConfigured: Boolean(embeddingApiKey) };
}

function normalizeModelProfiles(value: unknown, existing: unknown) {
  if (value === undefined) return undefined;
  if (!Array.isArray(value) || value.length > 8) throw invalid("At most 8 model profiles are allowed");
  const prior = new Map((Array.isArray(existing) ? existing : []).map((profile: any) => [profile?.id, profile]));
  const providers = new Set(["openai", "anthropic", "google", "nvidia", "local"]);
  return value.map((profile: any) => {
    if (!profile || typeof profile !== "object" || typeof profile.id !== "string" || !/^[a-zA-Z0-9_-]{4,64}$/.test(profile.id)) throw invalid("Invalid model profile id");
    if (typeof profile.label !== "string" || !profile.label.trim() || profile.label.length > 60 || !providers.has(profile.provider) || typeof profile.modelName !== "string" || !profile.modelName.trim() || profile.modelName.length > 160) throw invalid("Invalid model profile");
    const previous = prior.get(profile.id) as any;
    const apiKey = typeof profile.apiKey === "string" && profile.apiKey.trim() ? encryptSecret(profile.apiKey.trim()) : previous?.apiKey || null;
    return { id: profile.id, label: profile.label.trim(), provider: profile.provider, modelName: profile.modelName.trim(), baseUrl: normalizeProviderBaseUrl(profile.provider, profile.baseUrl)?.slice(0, 300) || "", apiKey };
  });
}

const router = Router();
router.use(authenticate);
router.use(tenantContext);

router.get("/", async (req: AuthRequest, res) => {
  try {
    const list = await db.select().from(assistants).where(eq(assistants.organizationId, req.organization!.id));
    if (list.length === 0) {
      if (!["owner", "admin"].includes(req.organization!.role)) return res.json([]);
      const [newAssistant] = await db.insert(assistants).values({ organizationId: req.organization!.id, name: "Support AI", widgetApiKey: newWidgetApiKey() }).returning();
      return res.json([withoutSecrets(newAssistant)]);
    }
    const readyList = await Promise.all(list.map(async (assistant) => {
      if (assistant.widgetApiKey) return assistant;
      const [updated] = await db.update(assistants).set({ widgetApiKey: newWidgetApiKey(), updatedAt: new Date() }).where(eq(assistants.id, assistant.id)).returning();
      return updated;
    }));
    return res.json(readyList.map(withoutSecrets));
  } catch (error) {
    return sendInternalError(req, res, error, { code: "ASSISTANTS_LIST_FAILED", message: "Unable to load assistants" });
  }
});

router.put("/:id", requireRole(["owner", "admin"]), async (req: AuthRequest, res) => {
  try {
    const body = requirePlainObject(req.body);
    if (!body) throw invalid("Request body must be a JSON object");
    const { name, systemPrompt, modelProvider, modelName, apiKey, baseUrl, embeddingProvider, embeddingModel, embeddingApiKey, embeddingBaseUrl, temperature, handoffEnabled, handoffKeywords, primaryColor, welcomeMessage, widgetAllowedOrigins, chatPageEnabled, widgetSettings, modelProfiles, activeModelProfileId } = body;
    if (name !== undefined && (typeof name !== "string" || !name.trim() || name.trim().length > 120)) throw invalid("Assistant name must be between 1 and 120 characters");
    if (systemPrompt !== undefined && (typeof systemPrompt !== "string" || systemPrompt.length > 16_000)) throw invalid("System prompt exceeds 16,000 characters");
    if (modelProvider !== undefined && (typeof modelProvider !== "string" || !["openai", "anthropic", "google", "nvidia", "local"].includes(modelProvider))) throw invalid("Unsupported model provider");
    if (modelName !== undefined && (typeof modelName !== "string" || !modelName.trim() || modelName.length > 160)) throw invalid("Invalid model name");
    let parsedTemperature: number | undefined;
    if (temperature !== undefined) {
      parsedTemperature = typeof temperature === "number" ? temperature : Number(temperature);
      if (!Number.isFinite(parsedTemperature) || parsedTemperature < 0 || parsedTemperature > 2) throw invalid("Temperature must be between 0 and 2");
    }
    if (primaryColor !== undefined && (typeof primaryColor !== "string" || !/^#[0-9a-f]{3,8}$/i.test(primaryColor.trim()))) throw invalid("Primary color must be a hex color");
    if (welcomeMessage !== undefined && (typeof welcomeMessage !== "string" || welcomeMessage.length > 2_000)) throw invalid("Welcome message exceeds 2,000 characters");
    if (handoffKeywords !== undefined && (!Array.isArray(handoffKeywords) || handoffKeywords.length > 30 || handoffKeywords.some((kw) => typeof kw !== "string" || kw.length > 80))) throw invalid("Invalid handoff keywords");
    if (apiKey !== undefined && apiKey !== null && typeof apiKey !== "string") throw invalid("Invalid API key");
    if (embeddingApiKey !== undefined && embeddingApiKey !== null && typeof embeddingApiKey !== "string") throw invalid("Invalid embedding API key");
    const normalizedOrigins = widgetAllowedOrigins === undefined ? undefined : normalizeWidgetOrigins(widgetAllowedOrigins);
    const [existingAssistant] = await db.select({ modelProfiles: assistants.modelProfiles, modelProvider: assistants.modelProvider, embeddingProvider: assistants.embeddingProvider, embeddingModel: assistants.embeddingModel, embeddingBaseUrl: assistants.embeddingBaseUrl }).from(assistants).where(and(eq(assistants.id, req.params.id), eq(assistants.organizationId, req.organization!.id))).limit(1);
    if (!existingAssistant) return res.status(404).json({ error: "Assistant not found" });
    validateEmbeddingConfiguration(embeddingProvider ?? existingAssistant.embeddingProvider, embeddingModel ?? existingAssistant.embeddingModel, embeddingBaseUrl ?? existingAssistant.embeddingBaseUrl);
    const normalizedProfiles = normalizeModelProfiles(modelProfiles, existingAssistant.modelProfiles);
    const normalizedBaseUrl = normalizeProviderBaseUrl(modelProvider ?? existingAssistant.modelProvider, baseUrl);
    const normalizedEmbeddingBaseUrl = embeddingBaseUrl === undefined ? undefined : "";
    if (activeModelProfileId !== undefined && activeModelProfileId !== null && (typeof activeModelProfileId !== "string" || !normalizedProfiles || !normalizedProfiles.some((profile) => profile.id === activeModelProfileId))) throw invalid("Active model profile does not exist");
    const [updated] = await db.update(assistants).set({
      name: typeof name === "string" ? name.trim() : undefined,
      systemPrompt: typeof systemPrompt === "string" ? systemPrompt : undefined,
      modelProvider: typeof modelProvider === "string" ? modelProvider : undefined,
      modelName: typeof modelName === "string" ? modelName.trim() : undefined,
      apiKey: typeof apiKey === "string" ? encryptSecret(apiKey) : undefined,
      baseUrl: normalizedBaseUrl,
      embeddingProvider: embeddingProvider !== undefined ? IngestionService.embeddingProvider : undefined,
      embeddingModel: embeddingModel !== undefined ? IngestionService.embeddingModel : undefined,
      embeddingApiKey: typeof embeddingApiKey === "string" ? encryptSecret(embeddingApiKey) : undefined,
      embeddingBaseUrl: normalizedEmbeddingBaseUrl,
      temperature: parsedTemperature,
      handoffEnabled: handoffEnabled !== undefined ? Boolean(handoffEnabled) : undefined,
      handoffKeywords: handoffKeywords as string[] | undefined,
      primaryColor: typeof primaryColor === "string" ? primaryColor.trim() : undefined,
      welcomeMessage: typeof welcomeMessage === "string" ? welcomeMessage : undefined,
      widgetAllowedOrigins: normalizedOrigins,
      chatPageEnabled: chatPageEnabled !== undefined ? Boolean(chatPageEnabled) : undefined,
      widgetSettings: widgetSettings !== undefined && typeof widgetSettings === "object" && !Array.isArray(widgetSettings) ? (widgetSettings as Record<string, unknown>) : undefined,
      modelProfiles: normalizedProfiles,
      activeModelProfileId: activeModelProfileId === null || typeof activeModelProfileId === "string" ? activeModelProfileId : undefined,
      updatedAt: new Date(),
    }).where(and(eq(assistants.id, req.params.id), eq(assistants.organizationId, req.organization!.id))).returning();
    if (!updated) return res.status(404).json({ error: "Assistant not found" });
    await AssistantVersionService.markLiveDraft(req.organization!.id, updated.id);
    return res.json(withoutSecrets(updated));
  } catch (error) {
    if (error instanceof PublicRequestError) return sendPublicError(res, error);
    return sendInternalError(req, res, error, { code: "ASSISTANT_UPDATE_FAILED", message: "Unable to update assistant" });
  }
});

router.post("/:id/widget-key/rotate", requireRole(["owner", "admin"]), async (req: AuthRequest, res) => {
  try {
    const [updated] = await db.update(assistants).set({ widgetApiKey: newWidgetApiKey(), updatedAt: new Date() }).where(and(eq(assistants.id, req.params.id), eq(assistants.organizationId, req.organization!.id))).returning();
    if (!updated) return res.status(404).json({ error: "Assistant not found" });
    return res.json(withoutSecrets(updated));
  } catch (error) {
    return sendInternalError(req, res, error, { code: "WIDGET_KEY_ROTATION_FAILED", message: "Unable to rotate widget key" });
  }
});

export default router;
