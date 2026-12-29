export const DASHBOARD_TABS = [
  "overview",
  "conversations",
  "tickets",
  "knowledge",
  "websites",
  "assistant",
  "agents",
  "customers",
  "analytics",
  "widget",
  "settings",
  "profile",
] as const;

export type DashboardTab = (typeof DASHBOARD_TABS)[number];

export const WORKSPACE_PATHS: Record<DashboardTab, string> = {
  overview: "/",
  conversations: "/inbox",
  tickets: "/tickets",
  knowledge: "/knowledge",
  websites: "/websites",
  assistant: "/assistant",
  agents: "/agents",
  customers: "/customers",
  analytics: "/analytics",
  widget: "/widget",
  settings: "/settings",
  profile: "/profile",
};

const pathToTabMap = new Map<string, DashboardTab>(
  (Object.entries(WORKSPACE_PATHS) as Array<[DashboardTab, string]>).map(
    ([tab, pathname]) => [pathname, tab],
  ),
);

export function workspacePathForTab(tab: DashboardTab): string {
  return WORKSPACE_PATHS[tab] ?? "/";
}

export function workspaceTabForPath(pathname: string): DashboardTab | null {
  const normalized =
    pathname.length > 1 && pathname.endsWith("/")
      ? pathname.slice(0, -1)
      : pathname;
  if (normalized === "/crawler") return "websites";
  if (normalized === "/conversations") return "conversations";
  return pathToTabMap.get(normalized) ?? null;
}

export function isDashboardTab(
  value: string | null | undefined,
): value is DashboardTab {
  return (
    typeof value === "string" && DASHBOARD_TABS.includes(value as DashboardTab)
  );
}
