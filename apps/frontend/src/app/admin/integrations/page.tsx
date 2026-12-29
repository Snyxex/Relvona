"use client";

import { type FormEvent, useCallback, useEffect, useState } from "react";
import WebhookSubscriptionsSection from "@/features/integrations/WebhookSubscriptionsSection";
import type {
  Connection,
  Subscription,
  SyncAudit,
  SyncExecution,
  SyncMode,
  SyncRule,
} from "@/features/integrations/types";
import { api } from "@/lib/api";

export default function AdminIntegrationsPage() {
  const [subscriptions, setSubscriptions] = useState<Subscription[]>([]);
  const [connections, setConnections] = useState<Connection[]>([]);
  const [syncRules, setSyncRules] = useState<SyncRule[]>([]);
  const [syncExecutions, setSyncExecutions] = useState<SyncExecution[]>([]);
  const [syncConnectionId, setSyncConnectionId] = useState("");
  const [syncMode, setSyncMode] = useState<SyncMode>("create");
  const [syncLoading, setSyncLoading] = useState(false);
  const [auditFor, setAuditFor] = useState<string | null>(null);
  const [syncAudit, setSyncAudit] = useState<SyncAudit[]>([]);
  const [remoteIds, setRemoteIds] = useState<Record<string, string>>({});
  const [eventTypes, setEventTypes] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [provider, setProvider] = useState<"hubspot" | "zendesk">("hubspot");
  const [integrationName, setIntegrationName] = useState("");
  const [providerToken, setProviderToken] = useState("");
  const [zendeskSubdomain, setZendeskSubdomain] = useState("");
  const [zendeskEmail, setZendeskEmail] = useState("");
  const [integrationLoading, setIntegrationLoading] = useState(false);

  const load = useCallback(async () => {
    setError("");
    try {
      const [
        subscriptionsResult,
        eventsResult,
        connectionsResult,
        rulesResult,
        executionsResult,
      ] = await Promise.all([
        api.get("/webhooks"),
        api.get("/webhooks/event-types"),
        api.get("/integrations"),
        api.get("/integrations/sync/rules"),
        api.get("/integrations/sync/executions"),
      ]);
      setSubscriptions(subscriptionsResult.data);
      setEventTypes(eventsResult.data);
      setConnections(connectionsResult.data);
      setSyncRules(rulesResult.data);
      setSyncExecutions(executionsResult.data);
      const zendeskConnections = (
        connectionsResult.data as Connection[]
      ).filter((connection) => connection.provider === "zendesk");
      if (!syncConnectionId && zendeskConnections[0])
        setSyncConnectionId(zendeskConnections[0].id);
    } catch (e: any) {
      setError(
        e.response?.data?.error ||
          "Integrationen konnten nicht geladen werden.",
      );
    }
  }, [syncConnectionId]);
  useEffect(() => {
    void load();
  }, [load]);

  async function createIntegration(event: FormEvent) {
    event.preventDefault();
    setIntegrationLoading(true);
    setError("");
    try {
      const config =
        provider === "zendesk"
          ? { subdomain: zendeskSubdomain, email: zendeskEmail }
          : {};
      const credentials =
        provider === "hubspot"
          ? { accessToken: providerToken }
          : { apiToken: providerToken };
      const { data } = await api.post("/integrations", {
        provider,
        name: integrationName,
        config,
        credentials,
      });
      setProviderToken("");
      setIntegrationName("");
      setZendeskSubdomain("");
      setZendeskEmail("");
      await load();
      try {
        await api.post(`/integrations/${data.id}/test`);
        await load();
      } catch {
        /* status is stored by backend */
      }
    } catch (e: any) {
      setError(
        e.response?.data?.error || "Integration konnte nicht erstellt werden.",
      );
    } finally {
      setIntegrationLoading(false);
    }
  }

  async function testIntegration(connection: Connection) {
    setIntegrationLoading(true);
    setError("");
    try {
      await api.post(`/integrations/${connection.id}/test`);
      await load();
    } catch (e: any) {
      setError(e.response?.data?.error || "Verbindungstest fehlgeschlagen.");
      await load();
    } finally {
      setIntegrationLoading(false);
    }
  }

  async function toggleIntegration(connection: Connection) {
    try {
      await api.patch(`/integrations/${connection.id}`, {
        enabled: !connection.enabled,
      });
      await load();
    } catch (e: any) {
      setError(
        e.response?.data?.error ||
          "Integration konnte nicht aktualisiert werden.",
      );
    }
  }

  async function removeIntegration(connection: Connection) {
    if (!window.confirm(`Integration „${connection.name}“ wirklich löschen?`))
      return;
    try {
      await api.delete(`/integrations/${connection.id}`);
      await load();
    } catch (e: any) {
      setError(
        e.response?.data?.error || "Integration konnte nicht gelöscht werden.",
      );
    }
  }

  async function createSyncRule() {
    if (!syncConnectionId) return;
    setSyncLoading(true);
    setError("");
    try {
      const payload =
        syncMode === "create"
          ? {
              connectionId: syncConnectionId,
              eventType: "ticket.created",
              action: "zendesk.create_ticket",
            }
          : {
              connectionId: syncConnectionId,
              eventType: "ticket.updated",
              action: "zendesk.update_ticket",
            };
      await api.post("/integrations/sync/rules", payload);
      await load();
    } catch (e: any) {
      setError(
        e.response?.data?.error || "Sync-Regel konnte nicht erstellt werden.",
      );
    } finally {
      setSyncLoading(false);
    }
  }

  async function toggleSyncRule(rule: SyncRule) {
    setSyncLoading(true);
    setError("");
    try {
      await api.patch(`/integrations/sync/rules/${rule.id}`, {
        enabled: !rule.enabled,
      });
      await load();
    } catch (e: any) {
      setError(
        e.response?.data?.error ||
          "Sync-Regel konnte nicht aktualisiert werden.",
      );
    } finally {
      setSyncLoading(false);
    }
  }

  async function removeSyncRule(rule: SyncRule) {
    if (!window.confirm("Diese automatische Sync-Regel wirklich löschen?"))
      return;
    setSyncLoading(true);
    setError("");
    try {
      await api.delete(`/integrations/sync/rules/${rule.id}`);
      await load();
    } catch (e: any) {
      setError(
        e.response?.data?.error || "Sync-Regel konnte nicht gelöscht werden.",
      );
    } finally {
      setSyncLoading(false);
    }
  }

  async function retrySyncExecution(execution: SyncExecution) {
    setSyncLoading(true);
    setError("");
    try {
      await api.post(`/integrations/sync/executions/${execution.id}/retry`);
      await load();
    } catch (e: any) {
      setError(
        e.response?.data?.error ||
          "Sync-Ausführung konnte nicht erneut eingeplant werden.",
      );
    } finally {
      setSyncLoading(false);
    }
  }

  async function confirmRemoteExecution(execution: SyncExecution) {
    const externalTicketId = remoteIds[execution.id]?.trim() || "";
    if (!/^[0-9]{1,20}$/.test(externalTicketId)) {
      setError("Eine gültige Zendesk-Ticket-ID ist erforderlich.");
      return;
    }
    if (
      !window.confirm(
        "Nur bestätigen, wenn der externe Zendesk-Datensatz manuell geprüft wurde. Die Ausführung wird als erfolgreich abgeschlossen.",
      )
    )
      return;
    setSyncLoading(true);
    setError("");
    try {
      await api.post(
        `/integrations/sync/executions/${execution.id}/confirm-remote`,
        { externalTicketId },
      );
      setRemoteIds((previous) => {
        const next = { ...previous };
        delete next[execution.id];
        return next;
      });
      await load();
    } catch (caught: any) {
      setError(
        caught.response?.data?.error || "Zendesk-Abgleich fehlgeschlagen.",
      );
    } finally {
      setSyncLoading(false);
    }
  }

  async function showSyncAudit(executionId: string) {
    setError("");
    setAuditFor(executionId);
    setSyncAudit([]);
    try {
      const response = await api.get(
        `/integrations/sync/executions/${executionId}/audit`,
      );
      setSyncAudit(response.data);
    } catch {
      setError("Audit-Verlauf konnte nicht geladen werden.");
    }
  }

  const zendeskConnections = connections.filter(
    (connection) => connection.provider === "zendesk",
  );
  const connectionName = (id: string) =>
    connections.find((connection) => connection.id === id)?.name || id;

  return (
    <main className="mx-auto max-w-6xl space-y-6 p-4 sm:p-8">
      <div>
        <p className="text-sm text-muted-foreground">Integrationen</p>
        <h1 className="text-2xl font-semibold">Provider & Webhooks</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Direkte CRM-/Support-Verbindungen, kontrollierte Automationen und
          signierte Events an externe Systeme verwalten.
        </p>
      </div>
      {error && (
        <div className="rounded-lg border border-destructive/40 p-3 text-sm text-destructive">
          {error}
        </div>
      )}

      <section className="rounded-xl border bg-card p-5">
        <h2 className="font-semibold">Direkte Integration hinzufügen</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Zugangsdaten werden verschlüsselt gespeichert und nach dem Speichern
          nicht wieder angezeigt.
        </p>
        <form onSubmit={createIntegration} className="mt-4 space-y-4">
          <div className="grid gap-3 md:grid-cols-2">
            <label className="text-sm">
              <span className="mb-1 block font-medium">Provider</span>
              <select
                value={provider}
                onChange={(e) =>
                  setProvider(e.target.value as "hubspot" | "zendesk")
                }
                className="w-full rounded-lg border bg-background px-3 py-2"
              >
                <option value="hubspot">HubSpot CRM</option>
                <option value="zendesk">Zendesk Support</option>
              </select>
            </label>
            <label className="text-sm">
              <span className="mb-1 block font-medium">Name</span>
              <input
                required
                value={integrationName}
                onChange={(e) => setIntegrationName(e.target.value)}
                placeholder={
                  provider === "hubspot"
                    ? "Primary HubSpot"
                    : "Customer Support Zendesk"
                }
                className="w-full rounded-lg border bg-background px-3 py-2"
              />
            </label>
          </div>
          {provider === "zendesk" && (
            <div className="grid gap-3 md:grid-cols-2">
              <label className="text-sm">
                <span className="mb-1 block font-medium">
                  Zendesk Subdomain
                </span>
                <div className="flex items-center rounded-lg border bg-background">
                  <input
                    required
                    value={zendeskSubdomain}
                    onChange={(e) => setZendeskSubdomain(e.target.value)}
                    placeholder="meinefirma"
                    className="min-w-0 flex-1 bg-transparent px-3 py-2 outline-none"
                  />
                  <span className="pr-3 text-xs text-muted-foreground">
                    .zendesk.com
                  </span>
                </div>
              </label>
              <label className="text-sm">
                <span className="mb-1 block font-medium">Account-E-Mail</span>
                <input
                  required
                  type="email"
                  value={zendeskEmail}
                  onChange={(e) => setZendeskEmail(e.target.value)}
                  placeholder="admin@example.com"
                  className="w-full rounded-lg border bg-background px-3 py-2"
                />
              </label>
            </div>
          )}
          <label className="block text-sm">
            <span className="mb-1 block font-medium">
              {provider === "hubspot"
                ? "HubSpot Access Token"
                : "Zendesk API Token"}
            </span>
            <input
              required
              type="password"
              autoComplete="new-password"
              value={providerToken}
              onChange={(e) => setProviderToken(e.target.value)}
              className="w-full rounded-lg border bg-background px-3 py-2"
            />
          </label>
          <button
            type="submit"
            disabled={integrationLoading}
            className="rounded-lg bg-foreground px-4 py-2 text-sm text-background disabled:opacity-50"
          >
            {integrationLoading
              ? "Speichert…"
              : "Integration speichern & testen"}
          </button>
        </form>
      </section>

      <section className="rounded-xl border bg-card p-5">
        <h2 className="mb-4 font-semibold">Direkte Verbindungen</h2>
        <div className="space-y-3">
          {connections.length ? (
            connections.map((connection) => (
              <div key={connection.id} className="rounded-lg border p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-medium">{connection.name}</p>
                      <span className="rounded-full border px-2 py-0.5 text-xs">
                        {connection.provider === "hubspot"
                          ? "HubSpot"
                          : "Zendesk"}
                      </span>
                      <span className="rounded-full border px-2 py-0.5 text-xs text-muted-foreground">
                        {connection.status}
                      </span>
                      <span className="rounded-full border px-2 py-0.5 text-xs text-muted-foreground">
                        {connection.enabled ? "aktiv" : "pausiert"}
                      </span>
                    </div>
                    {connection.provider === "zendesk" && (
                      <p className="mt-2 text-sm text-muted-foreground">
                        {connection.config.email} ·{" "}
                        {connection.config.subdomain}.zendesk.com
                      </p>
                    )}
                    <p className="mt-2 text-xs text-muted-foreground">
                      Credentials:{" "}
                      {connection.credentialsConfigured
                        ? "konfiguriert"
                        : "fehlen"}
                      {connection.lastTestedAt
                        ? ` · Zuletzt getestet: ${new Date(connection.lastTestedAt).toLocaleString("de-DE")}`
                        : ""}
                    </p>
                    {connection.lastError && (
                      <p className="mt-1 text-xs text-destructive">
                        {connection.lastError}
                      </p>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={integrationLoading}
                      onClick={() => testIntegration(connection)}
                      className="rounded-lg border px-3 py-1.5 text-xs disabled:opacity-50"
                    >
                      Testen
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleIntegration(connection)}
                      className="rounded-lg border px-3 py-1.5 text-xs"
                    >
                      {connection.enabled ? "Pausieren" : "Aktivieren"}
                    </button>
                    <button
                      type="button"
                      onClick={() => removeIntegration(connection)}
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
              Noch keine direkten Provider-Verbindungen angelegt.
            </p>
          )}
        </div>
      </section>

      <section className="rounded-xl border bg-card p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-semibold">Automatische Synchronisation</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Neue Regeln sind immer deaktiviert. Create legt das externe
              Zendesk-Ticket an; Update synchronisiert nur bereits verknüpfte
              Tickets.
            </p>
          </div>
          <button
            type="button"
            onClick={() => load()}
            className="rounded-lg border px-3 py-1.5 text-xs"
          >
            Aktualisieren
          </button>
        </div>
        <div className="mt-4 grid gap-3 md:grid-cols-[1fr_.8fr_auto]">
          <select
            value={syncConnectionId}
            onChange={(e) => setSyncConnectionId(e.target.value)}
            className="min-w-0 rounded-lg border bg-background px-3 py-2 text-sm"
          >
            <option value="">Zendesk-Verbindung wählen</option>
            {zendeskConnections.map((connection) => (
              <option key={connection.id} value={connection.id}>
                {connection.name}
              </option>
            ))}
          </select>
          <select
            value={syncMode}
            onChange={(e) => setSyncMode(e.target.value as SyncMode)}
            className="rounded-lg border bg-background px-3 py-2 text-sm"
          >
            <option value="create">Ticket erstellen</option>
            <option value="update">Status/Priorität aktualisieren</option>
          </select>
          <button
            type="button"
            disabled={!syncConnectionId || syncLoading}
            onClick={createSyncRule}
            className="rounded-lg bg-foreground px-4 py-2 text-sm text-background disabled:opacity-50"
          >
            Regel anlegen
          </button>
        </div>
        <div className="mt-4 space-y-2">
          {syncRules.length ? (
            syncRules.map((rule) => (
              <div
                key={rule.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3"
              >
                <div>
                  <p className="text-sm font-medium">
                    {rule.eventType} → {rule.action}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {connectionName(rule.connectionId)} ·{" "}
                    {rule.enabled ? "aktiv" : "deaktiviert"}
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={syncLoading}
                    onClick={() => toggleSyncRule(rule)}
                    className="rounded-lg border px-3 py-1.5 text-xs disabled:opacity-50"
                  >
                    {rule.enabled ? "Deaktivieren" : "Aktivieren"}
                  </button>
                  <button
                    type="button"
                    disabled={syncLoading}
                    onClick={() => removeSyncRule(rule)}
                    className="rounded-lg border px-3 py-1.5 text-xs text-destructive disabled:opacity-50"
                  >
                    Löschen
                  </button>
                </div>
              </div>
            ))
          ) : (
            <p className="text-sm text-muted-foreground">
              Noch keine automatischen Sync-Regeln angelegt.
            </p>
          )}
        </div>
        <div className="mt-5">
          <h3 className="text-sm font-medium">Letzte Sync-Ausführungen</h3>
          <div className="mt-2 space-y-2">
            {syncExecutions.length ? (
              syncExecutions.slice(0, 20).map((execution) => (
                <div
                  key={execution.id}
                  className="grid gap-2 rounded-lg border p-3 text-xs md:grid-cols-[1fr_.7fr_.7fr_2fr_auto]"
                >
                  <div>
                    <p className="font-medium">{execution.eventKey}</p>
                    <p className="text-muted-foreground">
                      {new Date(execution.createdAt).toLocaleString("de-DE")}
                    </p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Status</p>
                    <p>{execution.status}</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Extern</p>
                    <p>{execution.externalId || "–"}</p>
                  </div>
                  <div className="min-w-0">
                    <p className="text-muted-foreground">Fehler</p>
                    <p className="break-words">{execution.error || "–"}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void showSyncAudit(execution.id)}
                      className="rounded-lg border px-3 py-1.5 text-xs"
                    >
                      Audit
                    </button>
                    {execution.status === "failed" && (
                      <button
                        type="button"
                        disabled={syncLoading}
                        onClick={() => retrySyncExecution(execution)}
                        className="rounded-lg border px-3 py-1.5 text-xs disabled:opacity-50"
                      >
                        Erneut versuchen
                      </button>
                    )}
                    {execution.status === "needs_review" &&
                      syncRules.some(
                        (rule) =>
                          rule.id === execution.ruleId &&
                          rule.action !== "zendesk.create_ticket",
                      ) && (
                        <span className="text-xs text-muted-foreground">
                          Aktionsnachweis erforderlich; keine Bestätigung
                          möglich.
                        </span>
                      )}
                    {execution.status === "needs_review" &&
                      syncRules.some(
                        (rule) =>
                          rule.id === execution.ruleId &&
                          rule.action === "zendesk.create_ticket",
                      ) && (
                        <div className="space-y-2">
                          <label className="block text-xs">
                            Zendesk-Ticket-ID
                            <input
                              value={remoteIds[execution.id] || ""}
                              onChange={(event) =>
                                setRemoteIds((previous) => ({
                                  ...previous,
                                  [execution.id]: event.target.value,
                                }))
                              }
                              inputMode="numeric"
                              maxLength={20}
                              placeholder="Nach manueller Prüfung"
                              className="mt-1 w-44 rounded-lg border bg-background px-2 py-1"
                            />
                          </label>
                          <button
                            type="button"
                            disabled={
                              syncLoading ||
                              !/^[0-9]{1,20}$/.test(
                                remoteIds[execution.id] || "",
                              )
                            }
                            onClick={() =>
                              void confirmRemoteExecution(execution)
                            }
                            className="rounded-lg border px-3 py-1.5 text-xs disabled:opacity-50"
                          >
                            Extern bestätigen
                          </button>
                        </div>
                      )}
                  </div>
                </div>
              ))
            ) : (
              <p className="text-sm text-muted-foreground">
                Noch keine Sync-Ausführungen vorhanden.
              </p>
            )}
          </div>
        </div>
      </section>

      {auditFor && (
        <section className="rounded-xl border bg-card p-5">
          <div className="flex items-center justify-between gap-3">
            <h3 className="font-semibold">Sync-Audit-Verlauf</h3>
            <button
              type="button"
              onClick={() => setAuditFor(null)}
              className="rounded border px-3 py-1 text-xs"
            >
              Schließen
            </button>
          </div>
          <p className="mt-1 break-all text-xs text-muted-foreground">
            Ausführung: {auditFor}
          </p>
          <div className="mt-3 space-y-2">
            {syncAudit.map((entry) => (
              <div key={entry.id} className="rounded border p-3 text-sm">
                <p className="font-medium">{entry.action}</p>
                <p className="text-xs text-muted-foreground">
                  {new Date(entry.createdAt).toLocaleString("de-DE")} ·{" "}
                  {entry.actorName || entry.actorUserId || "Unbekannt"}
                </p>
                {entry.metadata?.externalTicketId && (
                  <p className="text-xs">
                    Zendesk-Ticket: {entry.metadata.externalTicketId}
                  </p>
                )}
              </div>
            ))}
            {syncAudit.length === 0 && (
              <p className="text-sm text-muted-foreground">
                Keine Audit-Einträge vorhanden.
              </p>
            )}
          </div>
        </section>
      )}

      <WebhookSubscriptionsSection
        subscriptions={subscriptions}
        eventTypes={eventTypes}
        onReload={load}
        onError={setError}
      />
    </main>
  );
}
