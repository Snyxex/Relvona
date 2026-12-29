"use client";

import { useQueryClient } from "@tanstack/react-query";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Bot, CheckCircle } from "lucide-react";
import AccessShell from "@/components/access-shell";
import ProfileWorkspace from "@/components/dashboard-tabs/profile-workspace";
import OrganizationSettings from "@/components/dashboard-tabs/organization-settings";
import WidgetDesigner from "@/components/dashboard-tabs/widget-designer";
import AssistantSettings from "@/components/dashboard-tabs/assistant-settings";
import TicketsWorkspace from "@/components/dashboard-tabs/tickets-workspace";
import ConversationsWorkspace, {
  type InboxConversation,
} from "@/components/dashboard-tabs/conversations-workspace";
import { useConversationRealtime } from "@/hooks/use-conversation-realtime";
import {
  KnowledgeWorkspace,
  WebsiteCrawlerWorkspace,
  type KnowledgeBase,
} from "@/components/dashboard-tabs/knowledge-workspaces";
import type { KnowledgeSource } from "@/components/knowledge-sources";
import {
  WorkspaceEmpty,
  WorkspaceHeader,
  WorkspaceToolbar,
} from "@/components/dashboard-tabs/workspace-primitives";
import {
  LazyAgentsTab,
  LazyAnalyticsTab,
  LazyCustomersTab,
  LazyOverviewTab,
} from "@/components/dashboard-tabs/lazy-tabs";
import WorkspaceLoginScreen from "@/features/auth/WorkspaceLoginScreen";
import { useInboxActions } from "@/features/inbox/use-inbox-actions";
import { useKnowledgeActions } from "@/features/knowledge/use-knowledge-actions";
import { useTicketActions } from "@/features/tickets/use-ticket-actions";
import WorkspaceSidebar from "@/features/workspace/WorkspaceSidebar";
import {
  invalidateWorkspaceDomain,
  useAgentsQuery,
  useAssistantsQuery,
  useCustomersQuery,
  useInboxConversationsQuery,
  useInboxMetaQuery,
  useKnowledgeQuery,
  useOverviewAnalyticsQuery,
  useTicketsQuery,
  workspaceKeys,
} from "@/features/workspace/queries";
import { api } from "@/lib/api";
import {
  type DashboardTab,
  dashboardNavigation,
  workspacePathForTab,
  workspaceTabForPath,
} from "@/lib/dashboard-navigation";
import { authClient } from "@/lib/auth-client";
import {
  type DashboardLanguage,
  localizeDashboard,
} from "@/lib/dashboard-i18n";
import {
  applyUserTheme,
  completeUserTheme,
  DEFAULT_USER_THEME,
  type UserThemePreferences,
} from "@/lib/user-theme";

export default function Dashboard({
  administration = false,
  initialTab,
}: {
  administration?: boolean;
  initialTab?: DashboardTab;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const queryClient = useQueryClient();
  const [auth, setAuth] = useState<{
    user: any;
    organizations: any[];
  } | null>(null);
  const [authChecking, setAuthChecking] = useState(true);
  const [activeOrg, setActiveOrg] = useState<any>(null);
  const [adminTab, setAdminTab] = useState<DashboardTab>(
    initialTab ?? (administration ? "assistant" : "overview"),
  );
  const routeTab =
    !administration && pathname ? workspaceTabForPath(pathname) : null;
  const activeTab: DashboardTab = administration
    ? adminTab
    : (routeTab ?? initialTab ?? "overview");

  const setActiveTab = useCallback(
    (tab: DashboardTab, queryString?: string) => {
      if (administration) {
        setAdminTab(tab);
        return;
      }
      const targetPath = workspacePathForTab(tab);
      const nextUrl = queryString ? `${targetPath}${queryString}` : targetPath;
      router.push(nextUrl);
    },
    [administration, router],
  );

  // Auth Form State
  const [isRegistering, setIsRegistering] = useState(false);
  const [authName, setAuthName] = useState("");
  const [authEmail, setAuthEmail] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [authOrgName, setAuthOrgName] = useState("");
  const [authError, setAuthError] = useState("");
  const [awaitingTwoFactor, setAwaitingTwoFactor] = useState(false);
  const [twoFactorLoginCode, setTwoFactorLoginCode] = useState("");

  // Inbox Filter & Presence States
  const [inboxState, setInboxState] = useState("");
  const [inboxPriority, setInboxPriority] = useState("");
  const [inboxAgentId, setInboxAgentId] = useState("");
  const [inboxFrom, setInboxFrom] = useState("");
  const [inboxTo, setInboxTo] = useState("");
  const [inboxSearch, setInboxSearch] = useState("");
  const [debouncedInboxSearch, setDebouncedInboxSearch] = useState("");
  const [inboxSort, setInboxSort] = useState("newest");
  const [agentPresence, setAgentPresence] = useState("OFFLINE");
  const [presenceLoaded, setPresenceLoaded] = useState(false);
  const [inboxTagId, setInboxTagId] = useState("");
  const [connected, setConnected] = useState(false);
  const [activeAssistant, setActiveAssistant] = useState<any>(null);
  const [notification, setNotification] = useState<string | null>(null);
  const [preferredLanguage, setPreferredLanguage] = useState("de");
  const [profileName, setProfileName] = useState("");
  const [profileAvatarUrl, setProfileAvatarUrl] = useState<string | null>(null);
  const [themePreferences, setThemePreferences] =
    useState<UserThemePreferences>(DEFAULT_USER_THEME);

  const tenantFetchEpoch = useRef(0);
  const activeOrgIdRef = useRef<string | undefined>(activeOrg?.id);
  activeOrgIdRef.current = activeOrg?.id;

  const showNotify = useCallback((msg: string) => {
    setNotification(msg);
    setTimeout(() => setNotification(null), 4000);
  }, []);

  const orgId = activeOrg?.id as string | undefined;
  const isAuthenticatedOrg = Boolean(auth && orgId);
  const inboxFilters = useMemo(
    () => ({
      state: inboxState,
      priority: inboxPriority,
      agentId: inboxAgentId,
      tagId: inboxTagId,
      from: inboxFrom,
      to: inboxTo,
      search: debouncedInboxSearch,
      sort: inboxSort,
    }),
    [
      inboxState,
      inboxPriority,
      inboxAgentId,
      inboxTagId,
      inboxFrom,
      inboxTo,
      debouncedInboxSearch,
      inboxSort,
    ],
  );

  const {
    newKbName,
    setNewKbName,
    selectedKbId,
    setSelectedKbId,
    docTitle,
    setDocTitle,
    docContent,
    setDocContent,
    docType,
    setDocType,
    docCategory,
    setDocCategory,
    docLanguage,
    setDocLanguage,
    pdfFile,
    setPdfFile,
    crawlUrl,
    setCrawlUrl,
    loading,
    resetKnowledgeInputs,
    handleCreateKnowledgeBase,
    handleCreateCrawlerKnowledgeBase,
    handleAddTextDocument,
    handleUploadPdf,
    handleCrawlWebsite,
  } = useKnowledgeActions({
    organizationId: orgId,
    queryClient,
    showNotify,
  });

  const {
    selectedConv,
    convMessages,
    setConvMessages,
    agentMsgInput,
    setAgentMsgInput,
    internalNoteInput,
    setInternalNoteInput,
    inboxTimeline,
    inboxHandoff,
    suggestion,
    setSuggestion,
    suggesting,
    translations,
    selectedConversationId,
    resetInboxSelection,
    handleSelectConversation,
    handleSuggestReply,
    handleInboxAction,
    handleToggleConversationTag,
    handlePresenceChange,
    handleAddInternalNote,
    handleTranslateMessage,
    handleSendAgentMessage,
    handleResolveConversation,
  } = useInboxActions({
    activeOrgIdRef,
    preferredLanguage,
    queryClient,
    showNotify,
    setAgentPresence,
    setPresenceLoaded,
  });

  const {
    selectedTicket,
    ticketCommentsList,
    commentInput,
    setCommentInput,
    resetTicketState,
    handleSelectTicket,
    handleTicketStatusChange,
    handleAddTicketComment,
    handleOpenTicketConversation,
  } = useTicketActions({
    activeOrgIdRef,
    queryClient,
    currentUser: auth?.user,
    showNotify,
    setActiveTab,
    onSelectConversation: handleSelectConversation,
  });

  const overviewAnalyticsQuery = useOverviewAnalyticsQuery(
    orgId,
    isAuthenticatedOrg && activeTab === "analytics",
  );
  const conversationsQuery = useInboxConversationsQuery(
    orgId,
    inboxFilters,
    isAuthenticatedOrg && activeTab === "conversations",
  );
  const inboxMetaQuery = useInboxMetaQuery(
    orgId,
    isAuthenticatedOrg && activeTab === "conversations",
  );
  const ticketsQuery = useTicketsQuery(
    orgId,
    isAuthenticatedOrg && activeTab === "tickets",
  );
  const knowledgeQuery = useKnowledgeQuery(
    orgId,
    isAuthenticatedOrg &&
      (activeTab === "knowledge" || activeTab === "websites"),
  );
  const assistantsQuery = useAssistantsQuery(
    orgId,
    isAuthenticatedOrg && (activeTab === "assistant" || activeTab === "widget"),
  );
  const agentsQuery = useAgentsQuery(
    orgId,
    isAuthenticatedOrg && activeTab === "agents",
  );
  const customersQuery = useCustomersQuery(
    orgId,
    isAuthenticatedOrg && activeTab === "customers",
  );

  const overviewMetrics = overviewAnalyticsQuery.data ?? null;
  const conversationsList = (conversationsQuery.data ??
    []) as InboxConversation[];
  const inboxTags = inboxMetaQuery.data?.tags ?? [];
  const inboxAgents = inboxMetaQuery.data?.agents ?? [];
  const ticketsList = (ticketsQuery.data ?? []) as any[];
  const knowledgeBases = (knowledgeQuery.data?.bases ?? []) as KnowledgeBase[];
  const knowledgeSources = (knowledgeQuery.data?.sources ??
    []) as KnowledgeSource[];
  const assistantsList = (assistantsQuery.data ?? []) as any[];
  const agentsList = (agentsQuery.data ?? []) as any[];
  const customersList = (customersQuery.data ?? []) as any[];

  useEffect(() => {
    let active = true;
    const initialize = async () => {
      const activeOrgId = localStorage.getItem("active_org_id");
      try {
        const bootstrap = await api.get("/auth/bootstrap-status");
        if (bootstrap.data.required) {
          active = false;
          window.location.replace("/setup/platform-admin");
          return;
        }
        const session = await authClient.getSession();
        if (session.error || !session.data?.user) return;
        if (administration) {
          const [me, list] = await Promise.all([
            api.get("/auth/me"),
            api.get("/admin/organizations"),
          ]);
          if (!active) return;
          const orgs = list.data.map((org: any) => ({ ...org, role: "admin" }));
          const user = me.data.user;
          setAuth({ user, organizations: orgs });
          setPreferredLanguage(user.preferredLanguage || "de");
          setProfileName(user.name || "");
          setProfileAvatarUrl(user.avatarUrl || null);
          setThemePreferences(completeUserTheme(user.themePreferences));
          setActiveOrg(
            orgs.find((org: any) => org.id === activeOrgId) || orgs[0],
          );
          return;
        }
        const [me, memberships] = await Promise.all([
          api.get("/auth/me"),
          api.get("/auth/organizations"),
        ]);
        if (!active) return;
        const user = me.data.user;
        const orgs = memberships.data;
        setAuth({ user, organizations: orgs });
        setPreferredLanguage(user.preferredLanguage || "de");
        setProfileName(user.name || "");
        setProfileAvatarUrl(user.avatarUrl || null);
        setThemePreferences(completeUserTheme(user.themePreferences));
        const currentOrg =
          orgs.find((o: any) => o.id === activeOrgId) || orgs[0];
        if (currentOrg) {
          setActiveOrg(currentOrg);
          localStorage.setItem("active_org_id", currentOrg.id);
        }
      } catch {
        if (active) setAuth(null);
      } finally {
        if (active) setAuthChecking(false);
      }
    };
    void initialize();
    return () => {
      active = false;
    };
  }, [administration]);

  useEffect(() => {
    const timer = window.setTimeout(
      () => setDebouncedInboxSearch(inboxSearch),
      350,
    );
    return () => window.clearTimeout(timer);
  }, [inboxSearch]);

  // A visible, authenticated dashboard provides the freshness signal for routing.
  // Persisted AWAY/OFFLINE values are never overridden by a heartbeat.
  useEffect(() => {
    const userId = auth?.user?.id;
    if (administration || !userId || !activeOrg?.id) return;
    let mounted = true;
    setPresenceLoaded(false);
    void api
      .get("/conversations/meta/agents")
      .then(({ data }) => {
        if (!mounted) return;
        const status = data.find(
          (agent: { id: string; presence?: string }) => agent.id === userId,
        )?.presence;
        setAgentPresence(
          ["ONLINE", "AWAY", "OFFLINE"].includes(status) ? status : "OFFLINE",
        );
        setPresenceLoaded(true);
      })
      .catch(() => {
        if (mounted) {
          setAgentPresence("OFFLINE");
          setPresenceLoaded(false);
        }
      });
    return () => {
      mounted = false;
    };
  }, [administration, auth?.user?.id, activeOrg?.id]);

  useEffect(() => {
    if (
      administration ||
      !presenceLoaded ||
      agentPresence !== "ONLINE" ||
      !activeOrg?.id
    )
      return;
    const heartbeat = () => {
      if (document.visibilityState !== "visible") return;
      void api
        .put("/conversations/meta/presence", { status: "ONLINE" })
        .catch(() => undefined);
    };
    heartbeat();
    const id = window.setInterval(heartbeat, 60_000);
    return () => window.clearInterval(id);
  }, [administration, presenceLoaded, agentPresence, activeOrg?.id]);

  useEffect(() => {
    applyUserTheme(themePreferences);
  }, [themePreferences]);

  useEffect(() => {
    const language = preferredLanguage as DashboardLanguage;
    const updateLanguage = () => localizeDashboard(language);
    updateLanguage();
    const observer = new MutationObserver(updateLanguage);
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true,
    });
    return () => observer.disconnect();
  }, [preferredLanguage]);

  useConversationRealtime({
    enabled: Boolean(auth) && activeTab === "conversations",
    organizationId: activeOrg?.id,
    conversationId: selectedConv?.id,
    conversationOrganizationId: selectedConv?.organizationId,
    setMessages: setConvMessages,
    setConnected,
    setNotification,
  });

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError("");
    try {
      const result = await authClient.signIn.email({
        email: authEmail,
        password: authPassword,
      });
      if (result.error)
        throw new Error(result.error.message || "Anmeldung fehlgeschlagen.");
      if ((result.data as any)?.twoFactorRedirect) {
        setAwaitingTwoFactor(true);
        setAuthPassword("");
        return;
      }
      const [me, memberships] = await Promise.all([
        api.get("/auth/me"),
        api.get("/auth/organizations"),
      ]);
      const user = me.data.user;
      const organizations = memberships.data;

      setAuth({ user, organizations });
      setPreferredLanguage(user.preferredLanguage || "de");
      setProfileName(user.name || "");
      setProfileAvatarUrl(user.avatarUrl || null);
      setThemePreferences(completeUserTheme(user.themePreferences));
      if (organizations.length > 0) {
        setActiveOrg(organizations[0]);
        localStorage.setItem("active_org_id", organizations[0].id);
      }
      if (user.systemRole === "superadmin") window.location.assign("/admin");
      showNotify(`Welcome back, ${user.name}!`);
    } catch (err: any) {
      setAuthError(
        err.response?.data?.error ||
          "Login failed. Please check your credentials.",
      );
    }
  };

  const handleTwoFactorLogin = async () => {
    setAuthError("");
    try {
      const result = await authClient.twoFactor.verifyTotp({
        code: twoFactorLoginCode,
        trustDevice: true,
      });
      if (result.error)
        throw new Error(
          result.error.message || "Der Authenticator-Code ist ungültig.",
        );
      const { data } = await api.get("/auth/me");
      window.location.assign(
        data.user.systemRole === "superadmin" ? "/admin" : "/",
      );
    } catch (error: any) {
      setAuthError(error.message || "2FA-Bestätigung fehlgeschlagen.");
    }
  };

  const handleLogout = async () => {
    await authClient.signOut();
    localStorage.removeItem("active_org_id");
    tenantFetchEpoch.current += 1;
    queryClient.removeQueries({ queryKey: workspaceKeys.all });
    resetInboxSelection();
    resetTicketState();
    resetKnowledgeInputs();
    setConnected(false);
    setActiveAssistant(null);
    setAuth(null);
    setActiveOrg(null);
  };

  // Public registration is deliberately unavailable. Accounts are provisioned
  // by an invitation or the one-time platform bootstrap flow.
  const handleRegister = (event: React.FormEvent) => {
    event.preventDefault();
    setAuthError(
      "Öffentliche Registrierung ist deaktiviert. Verwenden Sie eine Organisationseinladung.",
    );
  };

  useEffect(() => {
    if (knowledgeBases.length > 0 && !selectedKbId) {
      setSelectedKbId(knowledgeBases[0].id);
    }
  }, [knowledgeBases, selectedKbId]);

  useEffect(() => {
    if (assistantsList.length > 0 && !activeAssistant) {
      setActiveAssistant(assistantsList[0]);
    }
  }, [assistantsList, activeAssistant]);

  useEffect(() => {
    const ownPresence = inboxAgents.find(
      (agent: any) => agent.id === auth?.user?.id,
    )?.presence;
    if (ownPresence) setAgentPresence(ownPresence);
  }, [inboxAgents, auth?.user?.id]);

  const fetchTenantData = useCallback(async () => {
    const requestedOrgId = activeOrgIdRef.current;
    if (!requestedOrgId) return;
    if (activeTab === "overview") {
      await invalidateWorkspaceDomain(queryClient, requestedOrgId, "overview");
      return;
    }
    if (activeTab === "analytics") {
      await invalidateWorkspaceDomain(queryClient, requestedOrgId, "overview");
      return;
    }
    if (activeTab === "conversations") {
      await invalidateWorkspaceDomain(
        queryClient,
        requestedOrgId,
        "conversations",
      );
      return;
    }
    if (activeTab === "tickets") {
      await invalidateWorkspaceDomain(queryClient, requestedOrgId, "tickets");
      return;
    }
    if (activeTab === "knowledge" || activeTab === "websites") {
      await invalidateWorkspaceDomain(queryClient, requestedOrgId, "knowledge");
      return;
    }
    if (activeTab === "assistant" || activeTab === "widget") {
      await invalidateWorkspaceDomain(
        queryClient,
        requestedOrgId,
        "assistants",
      );
      return;
    }
    if (activeTab === "agents") {
      await invalidateWorkspaceDomain(queryClient, requestedOrgId, "agents");
      return;
    }
    if (activeTab === "customers") {
      await invalidateWorkspaceDomain(queryClient, requestedOrgId, "customers");
    }
  }, [activeTab, queryClient]);

  const handleProfileImage = (file: File | undefined) => {
    if (!file) return;
    if (
      !["image/png", "image/jpeg", "image/webp"].includes(file.type) ||
      file.size > 1024 * 1024
    ) {
      showNotify("Use a PNG, JPEG, or WebP image up to 1 MB");
      return;
    }
    const reader = new FileReader();
    reader.onload = () =>
      setProfileAvatarUrl(
        typeof reader.result === "string" ? reader.result : null,
      );
    reader.readAsDataURL(file);
  };

  const handleSaveProfile = async (event: React.FormEvent) => {
    event.preventDefault();
    try {
      const res = await api.patch("/auth/me/preferences", {
        name: profileName,
        avatarUrl: profileAvatarUrl,
        preferredLanguage,
        themePreferences,
      });
      if (auth) {
        const user = { ...auth.user, ...res.data };
        setAuth({ ...auth, user });
      }
      setThemePreferences(completeUserTheme(res.data.themePreferences));
      showNotify("Profile saved");
    } catch (err: any) {
      showNotify(err.response?.data?.error || "Could not save profile");
    }
  };

  const handleSaveAssistantSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeAssistant) return;
    try {
      const res = await api.put(
        `/assistants/${activeAssistant.id}`,
        activeAssistant,
      );
      setActiveAssistant(res.data);
      showNotify("Assistant settings saved!");
    } catch (err: any) {
      showNotify(err.response?.data?.error || "Failed to save settings");
    }
  };

  const handleRotateWidgetKey = async () => {
    if (!activeAssistant) return;
    if (
      !window.confirm(
        "Widget-Schlüssel erneuern? Der bisherige Schlüssel wird ungültig und alle eingebundenen Websites müssen ihren Widget-Key aktualisieren.",
      )
    )
      return;
    try {
      const res = await api.post(
        `/assistants/${activeAssistant.id}/widget-key/rotate`,
      );
      setActiveAssistant(res.data);
      queryClient.setQueryData(
        workspaceKeys.assistants(activeOrg?.id),
        (current: any[] | undefined) =>
          (current ?? []).map((assistant) =>
            assistant.id === res.data.id ? res.data : assistant,
          ),
      );
      showNotify(
        "Public widget key rotated. Update every external integration.",
      );
    } catch (err: any) {
      showNotify(err.response?.data?.error || "Failed to rotate widget key");
    }
  };

  // Deep-link sync for /inbox?conversation=<id> and /tickets?ticket=<id>
  const appliedDeepLinkRef = useRef<string>("");
  useEffect(() => {
    if (!isAuthenticatedOrg || typeof window === "undefined") return;
    const key = `${pathname}:${window.location.search}`;
    if (appliedDeepLinkRef.current === key) return;
    const params = new URLSearchParams(window.location.search);
    if (activeTab === "conversations") {
      const targetConvId = params.get("conversation");
      if (!targetConvId) {
        appliedDeepLinkRef.current = key;
        return;
      }
      const match = conversationsList.find((item) => item.id === targetConvId);
      if (match) {
        appliedDeepLinkRef.current = key;
        if (selectedConversationId.current !== targetConvId) {
          void handleSelectConversation(match);
        }
      }
    } else if (activeTab === "tickets") {
      const targetTicketId = params.get("ticket");
      if (!targetTicketId) {
        appliedDeepLinkRef.current = key;
        return;
      }
      const match = ticketsList.find((item) => item.id === targetTicketId);
      if (match) {
        appliedDeepLinkRef.current = key;
        if (selectedTicket?.id !== targetTicketId) {
          void handleSelectTicket(match);
        }
      }
    }
  }, [
    isAuthenticatedOrg,
    pathname,
    activeTab,
    conversationsList,
    ticketsList,
    selectedTicket?.id,
  ]);

  // --- Render Authentication Screen ---
  if (authChecking) {
    return (
      <AccessShell
        title="Arbeitsbereich wird vorbereitet"
        description="Dein Zugang und deine Organisation werden geladen."
      >
        <p role="status" className="rv-access-status">
          Relvona wird vorbereitet …
        </p>
      </AccessShell>
    );
  }

  if (!auth) {
    return (
      <WorkspaceLoginScreen
        authError={authError}
        awaitingTwoFactor={awaitingTwoFactor}
        isRegistering={isRegistering}
        authName={authName}
        authOrgName={authOrgName}
        authEmail={authEmail}
        authPassword={authPassword}
        twoFactorLoginCode={twoFactorLoginCode}
        onAuthNameChange={setAuthName}
        onAuthOrgNameChange={setAuthOrgName}
        onAuthEmailChange={setAuthEmail}
        onAuthPasswordChange={setAuthPassword}
        onTwoFactorCodeChange={setTwoFactorLoginCode}
        onCancelTwoFactor={() => {
          setAwaitingTwoFactor(false);
          setTwoFactorLoginCode("");
        }}
        onSubmitLogin={handleLogin}
        onSubmitTwoFactor={() => void handleTwoFactorLogin()}
        onSubmitRegister={handleRegister}
      />
    );
  }

  const handleSelectOrganization = (selected: {
    id: string;
    name: string;
    role?: string;
  }) => {
    tenantFetchEpoch.current += 1;
    resetInboxSelection();
    resetTicketState();
    resetKnowledgeInputs();
    setInboxSearch("");
    setDebouncedInboxSearch("");
    setActiveAssistant(null);
    setActiveOrg(selected);
    localStorage.setItem("active_org_id", selected.id);
  };

  // --- Main SaaS Dashboard Layout ---
  return (
    <div
      className={`relvona-workspace flex h-screen bg-slate-950 text-slate-100 font-sans overflow-hidden ${activeTab === "overview" ? "relvona-workspace--overview" : ""}`}
    >
      {notification && (
        <div className="fixed top-4 right-4 z-50 bg-blue-600 text-white px-4 py-2.5 rounded-lg shadow-xl text-sm flex items-center gap-2 animate-bounce">
          <CheckCircle className="w-4 h-4" />
          <span>{notification}</span>
        </div>
      )}

      <WorkspaceSidebar
        administration={administration}
        activeTab={activeTab}
        activeOrg={activeOrg}
        organizations={auth.organizations}
        user={auth.user}
        onSelectOrg={handleSelectOrganization}
        onSelectTab={(tab) => setActiveTab(tab)}
        onLogout={() => void handleLogout()}
      />

      <main
        className={
          activeTab === "overview"
            ? "rv-main rv-main--overview flex-1 overflow-y-auto"
            : [
                  "analytics",
                  "customers",
                  "agents",
                  "tickets",
                  "conversations",
                  "knowledge",
                  "websites",
                  "assistant",
                  "widget",
                  "settings",
                  "profile",
                ].includes(activeTab)
              ? "rv-main rv-main--modern flex-1 overflow-y-auto p-6"
              : "rv-main flex-1 bg-slate-950 overflow-y-auto p-6"
        }
      >
        {activeTab !== "overview" && (
          <WorkspaceToolbar
            section={
              dashboardNavigation(administration).find(
                (item) => item.id === activeTab,
              )?.label ?? "Workspace"
            }
            user={auth.user}
            onOpenProfile={() => setActiveTab("profile")}
          />
        )}
        {activeTab === "profile" && (
          <ProfileWorkspace
            user={auth.user}
            name={profileName}
            avatarUrl={profileAvatarUrl}
            language={preferredLanguage}
            theme={themePreferences}
            onNameChange={setProfileName}
            onAvatarChange={setProfileAvatarUrl}
            onImageUpload={handleProfileImage}
            onLanguageChange={setPreferredLanguage}
            onThemeChange={setThemePreferences}
            onSave={handleSaveProfile}
            onUserChange={(user) =>
              setAuth({ ...auth, user: { ...auth.user, ...user } })
            }
          />
        )}

        {activeTab === "overview" && (
          <LazyOverviewTab
            key={activeOrg?.id ?? "no-organization"}
            organizationId={activeOrg?.id}
            user={auth.user}
            canManage={auth.user.systemRole === "superadmin"}
            onNavigate={(tab) => setActiveTab(tab)}
            onOpenTicket={(ticket) => {
              const selectedOrganizationId = activeOrg?.id;
              if (!selectedOrganizationId) return;
              setActiveTab("tickets", `?ticket=${ticket.id}`);
              void api
                .get("/tickets")
                .then(({ data }) => {
                  if (activeOrgIdRef.current !== selectedOrganizationId) return;
                  queryClient.setQueryData(
                    workspaceKeys.tickets(selectedOrganizationId),
                    data,
                  );
                  const fullTicket = data.find(
                    (candidate: { id: string }) => candidate.id === ticket.id,
                  );
                  if (fullTicket) void handleSelectTicket(fullTicket);
                })
                .catch(() => {
                  if (activeOrgIdRef.current === selectedOrganizationId) {
                    showNotify("Ticketliste konnte nicht geladen werden.");
                  }
                });
            }}
          />
        )}

        {activeTab === "analytics" && (
          <LazyAnalyticsTab
            overviewMetrics={overviewMetrics}
            onRefresh={() => void fetchTenantData()}
          />
        )}

        {activeTab === "agents" && <LazyAgentsTab agents={agentsList} />}

        {activeTab === "customers" && (
          <LazyCustomersTab customers={customersList} />
        )}

        {activeTab === "conversations" && (
          <ConversationsWorkspace
            key={activeOrg?.id ?? "no-organization"}
            currentUserId={auth?.user?.id}
            conversationsList={conversationsList}
            selectedConv={selectedConv}
            convMessages={convMessages}
            agentMsgInput={agentMsgInput}
            setAgentMsgInput={setAgentMsgInput}
            internalNoteInput={internalNoteInput}
            setInternalNoteInput={setInternalNoteInput}
            inboxState={inboxState}
            setInboxState={setInboxState}
            inboxPriority={inboxPriority}
            setInboxPriority={setInboxPriority}
            inboxAgentId={inboxAgentId}
            setInboxAgentId={setInboxAgentId}
            inboxFrom={inboxFrom}
            setInboxFrom={setInboxFrom}
            inboxTo={inboxTo}
            setInboxTo={setInboxTo}
            inboxSearch={inboxSearch}
            setInboxSearch={setInboxSearch}
            inboxSort={inboxSort}
            setInboxSort={setInboxSort}
            inboxTags={inboxTags}
            inboxAgents={inboxAgents}
            agentPresence={agentPresence}
            inboxTagId={inboxTagId}
            setInboxTagId={setInboxTagId}
            inboxTimeline={inboxTimeline}
            inboxHandoff={inboxHandoff}
            suggestion={suggestion}
            setSuggestion={setSuggestion}
            suggesting={suggesting}
            connected={connected}
            translations={translations}
            preferredLanguage={preferredLanguage}
            handleSelectConversation={handleSelectConversation}
            handleSendAgentMessage={handleSendAgentMessage}
            handleResolveConversation={handleResolveConversation}
            handleTranslateMessage={handleTranslateMessage}
            handlePresenceChange={handlePresenceChange}
            handleInboxAction={handleInboxAction}
            handleToggleConversationTag={handleToggleConversationTag}
            handleAddInternalNote={handleAddInternalNote}
            handleSuggestReply={handleSuggestReply}
          />
        )}

        {activeTab === "tickets" && (
          <TicketsWorkspace
            key={activeOrg?.id ?? "no-organization"}
            ticketsList={ticketsList}
            selectedTicket={selectedTicket}
            ticketCommentsList={ticketCommentsList}
            commentInput={commentInput}
            setCommentInput={setCommentInput}
            handleSelectTicket={handleSelectTicket}
            handleOpenTicketConversation={handleOpenTicketConversation}
            handleTicketStatusChange={handleTicketStatusChange}
            handleAddTicketComment={handleAddTicketComment}
          />
        )}

        {activeTab === "knowledge" && (
          <KnowledgeWorkspace
            organizationId={activeOrg?.id}
            canManage={["owner", "admin"].includes(activeOrg?.role)}
            knowledgeBases={knowledgeBases}
            knowledgeSources={knowledgeSources}
            selectedKbId={selectedKbId}
            setSelectedKbId={setSelectedKbId}
            fetchTenantData={fetchTenantData}
            showNotify={showNotify}
            loading={loading}
            newKbName={newKbName}
            setNewKbName={setNewKbName}
            handleCreateKnowledgeBase={handleCreateKnowledgeBase}
            handleAddTextDocument={handleAddTextDocument}
            handleUploadPdf={handleUploadPdf}
            docType={docType}
            setDocType={setDocType}
            docTitle={docTitle}
            setDocTitle={setDocTitle}
            docContent={docContent}
            setDocContent={setDocContent}
            docCategory={docCategory}
            setDocCategory={setDocCategory}
            docLanguage={docLanguage}
            setDocLanguage={setDocLanguage}
            pdfFile={pdfFile}
            setPdfFile={setPdfFile}
          />
        )}

        {activeTab === "websites" && (
          <WebsiteCrawlerWorkspace
            organizationId={activeOrg?.id}
            canManage={["owner", "admin"].includes(activeOrg?.role)}
            knowledgeBases={knowledgeBases}
            knowledgeSources={knowledgeSources}
            selectedKbId={selectedKbId}
            setSelectedKbId={setSelectedKbId}
            fetchTenantData={fetchTenantData}
            showNotify={showNotify}
            loading={loading}
            crawlUrl={crawlUrl}
            setCrawlUrl={setCrawlUrl}
            handleCreateCrawlerKnowledgeBase={handleCreateCrawlerKnowledgeBase}
            handleCrawlWebsite={handleCrawlWebsite}
          />
        )}

        {activeTab === "assistant" && !activeAssistant && (
          <div className="rv-assistant-workspace rv-config-workspace mx-auto max-w-4xl space-y-6">
            <WorkspaceHeader
              eyebrow="AI-KONFIGURATION"
              title="AI-Assistent"
              description="Verwalte deine AI-Assistenten und Modellprofile."
            />
            <div className="rv-config-card">
              <WorkspaceEmpty
                icon={Bot}
                title="Kein AI-Assistent verfügbar"
                description="Für diese Organisation ist noch keine Assistentenkonfiguration geladen."
              />
            </div>
          </div>
        )}

        {activeTab === "assistant" && activeAssistant && (
          <AssistantSettings
            key={activeAssistant.id}
            assistant={activeAssistant}
            onChange={setActiveAssistant}
            onSave={handleSaveAssistantSettings}
          />
        )}

        {activeTab === "widget" && activeOrg && activeAssistant && (
          <WidgetDesigner
            key={activeAssistant.id}
            assistant={activeAssistant}
            onChange={setActiveAssistant}
            onSave={handleSaveAssistantSettings}
            onRotateKey={() => {
              void handleRotateWidgetKey();
            }}
          />
        )}

        {activeTab === "settings" && activeOrg && (
          <OrganizationSettings
            key={activeOrg.id}
            organizationId={activeOrg.id}
            apiKey={activeOrg.apiKey}
            onKeyRotated={(orgId, apiKey) => {
              setActiveOrg((current: any) =>
                current?.id === orgId ? { ...current, apiKey } : current,
              );
              setAuth((current) =>
                current
                  ? {
                      ...current,
                      organizations: current.organizations.map((org: any) =>
                        org.id === orgId ? { ...org, apiKey } : org,
                      ),
                    }
                  : current,
              );
            }}
            notify={showNotify}
          />
        )}
      </main>
    </div>
  );
}
