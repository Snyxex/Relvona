"use client";

import {
  keepPreviousData,
  useQuery,
  type QueryClient,
} from "@tanstack/react-query";
import { api } from "@/lib/api";

export type OverviewMetric = {
  tickets: number;
  appointments: number;
  conversations: number;
  upcomingAppointments: number;
  averageFirstResponseMinutes: number | null;
  satisfactionRate: number | null;
  feedbackCount: number;
  previous: { tickets: number; appointments: number; conversations: number };
};

export type OverviewTicketRow = {
  id: string;
  number: number;
  subject: string;
  status: string;
  createdAt: string;
  customerName: string | null;
};

export type OverviewBookingRow = {
  id: string;
  title: string;
  startsAt: string;
  endsAt: string;
  guestName: string | null;
  meetingUrl: string | null;
};

export type DashboardOverviewReport = {
  generatedAt: string;
  days: number;
  access: { tickets: boolean; scheduling: boolean };
  kpis: OverviewMetric;
  volume: { day: string; tickets: number; conversations: number }[];
  categories: { name: string; total: number; share: number }[];
  categoriesTotal: number;
  status: { status: string; total: number; share: number }[];
  statusTotal: number;
  recentTickets: OverviewTicketRow[];
  upcomingAppointments: OverviewBookingRow[];
  activity: { id: string; eventType: string; createdAt: string }[];
};

export type InboxQueryFilters = {
  state: string;
  priority: string;
  agentId: string;
  tagId: string;
  from: string;
  to: string;
  search: string;
  sort: string;
};

export const workspaceKeys = {
  all: ["workspace"] as const,
  org: (orgId?: string) => ["workspace", orgId ?? "none"] as const,
  overviewReport: (orgId?: string, days = 30) =>
    ["workspace", orgId ?? "none", "overview-report", days] as const,
  overviewAnalytics: (orgId?: string) =>
    ["workspace", orgId ?? "none", "overview-analytics"] as const,
  conversations: (orgId?: string, filters?: InboxQueryFilters) =>
    ["workspace", orgId ?? "none", "conversations", filters ?? {}] as const,
  conversationsRoot: (orgId?: string) =>
    ["workspace", orgId ?? "none", "conversations"] as const,
  conversationMeta: (orgId?: string) =>
    ["workspace", orgId ?? "none", "conversation-meta"] as const,
  tickets: (orgId?: string) =>
    ["workspace", orgId ?? "none", "tickets"] as const,
  knowledge: (orgId?: string) =>
    ["workspace", orgId ?? "none", "knowledge"] as const,
  assistants: (orgId?: string) =>
    ["workspace", orgId ?? "none", "assistants"] as const,
  agents: (orgId?: string) => ["workspace", orgId ?? "none", "agents"] as const,
  customers: (orgId?: string) =>
    ["workspace", orgId ?? "none", "customers"] as const,
};

export function useOverviewReportQuery(
  organizationId: string | undefined,
  days: number,
) {
  return useQuery({
    queryKey: workspaceKeys.overviewReport(organizationId, days),
    enabled: Boolean(organizationId),
    staleTime: 25_000,
    refetchInterval: 60_000,
    placeholderData: keepPreviousData,
    queryFn: async ({ signal }) => {
      const { data } = await api.get<DashboardOverviewReport>(
        "/analytics/dashboard",
        {
          params: { days },
          signal,
        },
      );
      return data;
    },
  });
}

export function useOverviewAnalyticsQuery(
  organizationId: string | undefined,
  enabled: boolean,
) {
  return useQuery({
    queryKey: workspaceKeys.overviewAnalytics(organizationId),
    enabled: Boolean(organizationId) && enabled,
    staleTime: 25_000,
    queryFn: async ({ signal }) => {
      const { data } = await api.get("/analytics/overview", { signal });
      return data;
    },
  });
}

export function useInboxConversationsQuery(
  organizationId: string | undefined,
  filters: InboxQueryFilters,
  enabled: boolean,
) {
  return useQuery({
    queryKey: workspaceKeys.conversations(organizationId, filters),
    enabled: Boolean(organizationId) && enabled,
    staleTime: 10_000,
    placeholderData: keepPreviousData,
    queryFn: async ({ signal }) => {
      const { data } = await api.get("/conversations", {
        signal,
        params: {
          state: filters.state || undefined,
          priority: filters.priority || undefined,
          agentId: filters.agentId || undefined,
          tagId: filters.tagId || undefined,
          from: filters.from || undefined,
          to: filters.to || undefined,
          q: filters.search || undefined,
          sort: filters.sort,
        },
      });
      return data;
    },
  });
}

export function useInboxMetaQuery(
  organizationId: string | undefined,
  enabled: boolean,
) {
  return useQuery({
    queryKey: workspaceKeys.conversationMeta(organizationId),
    enabled: Boolean(organizationId) && enabled,
    staleTime: 30_000,
    queryFn: async ({ signal }) => {
      const [tags, agents] = await Promise.all([
        api.get("/conversations/meta/tags", { signal }),
        api.get("/conversations/meta/agents", { signal }),
      ]);
      return { tags: tags.data, agents: agents.data };
    },
  });
}

export function useTicketsQuery(
  organizationId: string | undefined,
  enabled: boolean,
) {
  return useQuery({
    queryKey: workspaceKeys.tickets(organizationId),
    enabled: Boolean(organizationId) && enabled,
    staleTime: 15_000,
    queryFn: async ({ signal }) => {
      const { data } = await api.get("/tickets", { signal });
      return data;
    },
  });
}

export function useKnowledgeQuery(
  organizationId: string | undefined,
  enabled: boolean,
) {
  return useQuery({
    queryKey: workspaceKeys.knowledge(organizationId),
    enabled: Boolean(organizationId) && enabled,
    staleTime: 15_000,
    queryFn: async ({ signal }) => {
      const [kbRes, srcRes] = await Promise.all([
        api.get("/knowledge/bases", { signal }),
        api.get("/knowledge/sources", { signal }),
      ]);
      return { bases: kbRes.data, sources: srcRes.data };
    },
  });
}

export function useAssistantsQuery(
  organizationId: string | undefined,
  enabled: boolean,
) {
  return useQuery({
    queryKey: workspaceKeys.assistants(organizationId),
    enabled: Boolean(organizationId) && enabled,
    staleTime: 30_000,
    queryFn: async ({ signal }) => {
      const { data } = await api.get("/assistants", { signal });
      return data;
    },
  });
}

export function useAgentsQuery(
  organizationId: string | undefined,
  enabled: boolean,
) {
  return useQuery({
    queryKey: workspaceKeys.agents(organizationId),
    enabled: Boolean(organizationId) && enabled,
    staleTime: 30_000,
    queryFn: async ({ signal }) => {
      const { data } = await api.get("/agents", { signal });
      return data;
    },
  });
}

export function useCustomersQuery(
  organizationId: string | undefined,
  enabled: boolean,
) {
  return useQuery({
    queryKey: workspaceKeys.customers(organizationId),
    enabled: Boolean(organizationId) && enabled,
    staleTime: 30_000,
    queryFn: async ({ signal }) => {
      const { data } = await api.get("/customers", { signal });
      return data;
    },
  });
}

export type WorkspaceInvalidationTarget =
  | "all"
  | "overview"
  | "conversations"
  | "tickets"
  | "knowledge"
  | "assistants"
  | "agents"
  | "customers";

export async function invalidateWorkspaceDomain(
  queryClient: QueryClient,
  organizationId: string | undefined,
  target: WorkspaceInvalidationTarget = "all",
): Promise<void> {
  if (!organizationId) return;
  if (target === "all") {
    await queryClient.invalidateQueries({
      queryKey: workspaceKeys.org(organizationId),
    });
    return;
  }
  if (target === "overview") {
    await Promise.all([
      queryClient.invalidateQueries({
        queryKey: workspaceKeys.overviewAnalytics(organizationId),
      }),
      queryClient.invalidateQueries({
        queryKey: ["workspace", organizationId, "overview-report"],
      }),
    ]);
    return;
  }
  if (target === "conversations") {
    await Promise.all([
      queryClient.invalidateQueries({
        queryKey: workspaceKeys.conversationsRoot(organizationId),
      }),
      queryClient.invalidateQueries({
        queryKey: workspaceKeys.conversationMeta(organizationId),
      }),
    ]);
    return;
  }
  await queryClient.invalidateQueries({
    queryKey: workspaceKeys[target](organizationId),
  });
}
