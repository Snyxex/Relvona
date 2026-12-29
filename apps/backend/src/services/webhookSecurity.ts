import { parseAllowedHosts, resolveAndAssertSafeTarget } from "./networkSafety.js";

export function isValidWebhookUrl(value: unknown): value is string {
  if (typeof value !== "string" || value.length > 500) return false;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && Boolean(url.hostname) && !url.username && !url.password && !url.hash;
  } catch {
    return false;
  }
}

export function webhookSafetyPolicy() {
  return {
    allowPrivate: process.env.WEBHOOK_ALLOW_PRIVATE_NETWORKS === "true",
    allowedPrivateHosts: parseAllowedHosts(process.env.ALLOWED_PRIVATE_WEBHOOK_HOSTS),
    allowedProtocols: ["https:"],
    policyLabel: "webhook",
  };
}

export async function assertWebhookUrlAllowed(value: string): Promise<void> {
  if (!isValidWebhookUrl(value)) throw new Error("Webhook URL must be a valid HTTPS URL");
  await resolveAndAssertSafeTarget(value, webhookSafetyPolicy());
}
