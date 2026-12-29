"use client";

import { type FormEvent, useState } from "react";
import { api } from "@/lib/api";
import type { Delivery, Subscription } from "./types";

interface WebhookSubscriptionsSectionProps {
  subscriptions: Subscription[];
  eventTypes: string[];
  onReload: () => Promise<void>;
  onError: (message: string) => void;
}

export default function WebhookSubscriptionsSection({
  subscriptions,
  eventTypes,
  onReload,
  onError,
}: WebhookSubscriptionsSectionProps) {
  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const [selectedEvents, setSelectedEvents] = useState<string[]>([
    "ticket.created",
  ]);
  const [secret, setSecret] = useState("");
  const [loading, setLoading] = useState(false);
  const [deliverySubscription, setDeliverySubscription] =
    useState<Subscription | null>(null);
  const [deliveries, setDeliveries] = useState<Delivery[]>([]);
  const [deliveryLoading, setDeliveryLoading] = useState(false);

  async function createWebhook(event: FormEvent) {
    event.preventDefault();
    setLoading(true);
    onError("");
    setSecret("");
    try {
      const { data } = await api.post("/webhooks", {
        name,
        url,
        eventTypes: selectedEvents,
      });
      setSecret(data.secret);
      setName("");
      setUrl("");
      await onReload();
    } catch (e: any) {
      onError(
        e.response?.data?.error || "Webhook konnte nicht erstellt werden.",
      );
    } finally {
      setLoading(false);
    }
  }

  async function toggle(subscription: Subscription) {
    try {
      await api.patch(`/webhooks/${subscription.id}`, {
        enabled: !subscription.enabled,
      });
      await onReload();
    } catch (e: any) {
      onError(
        e.response?.data?.error || "Webhook konnte nicht aktualisiert werden.",
      );
    }
  }

  async function rotate(subscription: Subscription) {
    if (
      !window.confirm(
        `Secret für „${subscription.name}“ rotieren? Das alte Secret wird sofort ungültig.`,
      )
    )
      return;
    try {
      const { data } = await api.post(
        `/webhooks/${subscription.id}/rotate-secret`,
      );
      setSecret(data.secret);
    } catch (e: any) {
      onError(e.response?.data?.error || "Secret konnte nicht rotiert werden.");
    }
  }

  async function remove(subscription: Subscription) {
    if (!window.confirm(`Webhook „${subscription.name}“ wirklich löschen?`))
      return;
    try {
      await api.delete(`/webhooks/${subscription.id}`);
      if (deliverySubscription?.id === subscription.id) {
        setDeliverySubscription(null);
        setDeliveries([]);
      }
      await onReload();
    } catch (e: any) {
      onError(
        e.response?.data?.error || "Webhook konnte nicht gelöscht werden.",
      );
    }
  }

  async function showDeliveries(subscription: Subscription) {
    setDeliverySubscription(subscription);
    setDeliveryLoading(true);
    onError("");
    try {
      const { data } = await api.get(`/webhooks/${subscription.id}/deliveries`);
      setDeliveries(data);
    } catch (e: any) {
      onError(
        e.response?.data?.error ||
          "Webhook-Zustellungen konnten nicht geladen werden.",
      );
    } finally {
      setDeliveryLoading(false);
    }
  }

  return (
    <>
      {secret && (
        <div className="rounded-xl border bg-card p-5">
          <h2 className="font-semibold">Signing Secret – nur jetzt sichtbar</h2>
          <p className="mt-2 break-all rounded-lg border bg-background p-3 font-mono text-sm">
            {secret}
          </p>
          <p className="mt-2 text-xs text-muted-foreground">
            Für die Prüfung: HMAC-SHA256 über <code>timestamp.body</code>,
            Header <code>X-SupportAI-Signature: v1=…</code>.
          </p>
        </div>
      )}

      <section className="rounded-xl border bg-card p-5">
        <h2 className="font-semibold">Webhook erstellen</h2>
        <form onSubmit={createWebhook} className="mt-4 space-y-4">
          <div className="grid gap-3 md:grid-cols-2">
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Name, z. B. CRM Sync"
              className="rounded-lg border bg-background px-3 py-2 text-sm"
            />
            <input
              required
              type="url"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://example.com/webhooks/support"
              className="rounded-lg border bg-background px-3 py-2 text-sm"
            />
          </div>
          <div>
            <p className="mb-2 text-sm font-medium">Events</p>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {eventTypes.map((type) => (
                <label
                  key={type}
                  className="flex items-center gap-2 rounded-lg border p-2 text-sm"
                >
                  <input
                    type="checkbox"
                    checked={selectedEvents.includes(type)}
                    onChange={(e) =>
                      setSelectedEvents((current) =>
                        e.target.checked
                          ? [...new Set([...current, type])]
                          : current.filter((item) => item !== type),
                      )
                    }
                  />
                  {type}
                </label>
              ))}
            </div>
          </div>
          <button
            type="submit"
            disabled={loading || selectedEvents.length === 0}
            className="rounded-lg bg-foreground px-4 py-2 text-sm text-background disabled:opacity-50"
          >
            {loading ? "Erstellt…" : "Webhook erstellen"}
          </button>
        </form>
      </section>

      <section className="rounded-xl border bg-card p-5">
        <h2 className="mb-4 font-semibold">Webhook Subscriptions</h2>
        <div className="space-y-3">
          {subscriptions.length ? (
            subscriptions.map((subscription) => (
              <div key={subscription.id} className="rounded-lg border p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="font-medium">{subscription.name}</p>
                      <span className="rounded-full border px-2 py-0.5 text-xs text-muted-foreground">
                        {subscription.enabled ? "aktiv" : "pausiert"}
                      </span>
                    </div>
                    <p className="mt-1 break-all text-sm text-muted-foreground">
                      {subscription.url}
                    </p>
                    <p className="mt-2 text-xs text-muted-foreground">
                      {subscription.eventTypes.join(", ")}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => void showDeliveries(subscription)}
                      className="rounded-lg border px-3 py-1.5 text-xs"
                    >
                      Zustellungen
                    </button>
                    <button
                      type="button"
                      onClick={() => void toggle(subscription)}
                      className="rounded-lg border px-3 py-1.5 text-xs"
                    >
                      {subscription.enabled ? "Pausieren" : "Aktivieren"}
                    </button>
                    <button
                      type="button"
                      onClick={() => void rotate(subscription)}
                      className="rounded-lg border px-3 py-1.5 text-xs"
                    >
                      Secret rotieren
                    </button>
                    <button
                      type="button"
                      onClick={() => void remove(subscription)}
                      className="rounded-lg border px-3 py-1.5 text-xs text-destructive"
                    >
                      Löschen
                    </button>
                  </div>
                </div>
              </div>
            ))
          ) : (
            <p className="text-sm text-muted-foreground">
              Noch keine Webhooks angelegt.
            </p>
          )}
        </div>
      </section>

      {deliverySubscription && (
        <section className="rounded-xl border bg-card p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-semibold">
                Zustellungen · {deliverySubscription.name}
              </h2>
              <p className="mt-1 text-xs text-muted-foreground">
                Die letzten 100 Delivery-Versuche aus der persistenten Outbox.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void showDeliveries(deliverySubscription)}
              disabled={deliveryLoading}
              className="rounded-lg border px-3 py-1.5 text-xs disabled:opacity-50"
            >
              Aktualisieren
            </button>
          </div>
          {deliveryLoading ? (
            <p className="text-sm text-muted-foreground">Lädt…</p>
          ) : deliveries.length ? (
            <div className="space-y-2">
              {deliveries.map((row) => (
                <div
                  key={row.delivery.id}
                  className="grid gap-2 rounded-lg border p-3 text-sm md:grid-cols-[1.2fr_.8fr_.7fr_.7fr_2fr]"
                >
                  <div>
                    <p className="font-medium">{row.eventType}</p>
                    <p className="text-xs text-muted-foreground">
                      {new Date(row.occurredAt).toLocaleString("de-DE")}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Status</p>
                    <p>{row.delivery.status}</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">HTTP</p>
                    <p>{row.delivery.responseStatus ?? "–"}</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Versuche</p>
                    <p>{row.delivery.attempts}</p>
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs text-muted-foreground">
                      Letzter Fehler
                    </p>
                    <p className="break-words text-xs">
                      {row.delivery.lastError || "–"}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              Noch keine Zustellungen vorhanden.
            </p>
          )}
        </section>
      )}
    </>
  );
}
