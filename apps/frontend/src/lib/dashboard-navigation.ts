import {
  DASHBOARD_TABS,
  type DashboardTab,
  isDashboardTab,
  WORKSPACE_PATHS,
  workspacePathForTab,
  workspaceTabForPath,
} from "@relvona/contracts/navigation";
import type { LucideIcon } from "lucide-react";
import {
  BarChart3,
  BookOpen,
  Bot,
  Globe,
  MessageSquare,
  Settings,
  Sliders,
  Sparkles,
  Ticket,
  UserCheck,
  Users,
} from "lucide-react";

export {
  DASHBOARD_TABS,
  type DashboardTab,
  isDashboardTab,
  WORKSPACE_PATHS,
  workspacePathForTab,
  workspaceTabForPath,
};

type NavigationItem = {
  id: DashboardTab;
  label: string;
  href: string;
  icon: LucideIcon;
  adminOnly?: boolean;
};

const NAVIGATION: readonly NavigationItem[] = [
  { id: "overview", label: "Dashboard", href: WORKSPACE_PATHS.overview, icon: BarChart3 },
  { id: "conversations", label: "Unterhaltungen", href: WORKSPACE_PATHS.conversations, icon: MessageSquare },
  { id: "tickets", label: "Tickets", href: WORKSPACE_PATHS.tickets, icon: Ticket },
  { id: "knowledge", label: "Wissensdatenbank", href: WORKSPACE_PATHS.knowledge, icon: BookOpen },
  { id: "websites", label: "Web-Crawler", href: WORKSPACE_PATHS.websites, icon: Globe },
  { id: "assistant", label: "AI-Assistent", href: WORKSPACE_PATHS.assistant, icon: Bot, adminOnly: true },
  { id: "agents", label: "Support-Team", href: WORKSPACE_PATHS.agents, icon: Users, adminOnly: true },
  { id: "customers", label: "Kunden", href: WORKSPACE_PATHS.customers, icon: UserCheck },
  { id: "analytics", label: "Analytics", href: WORKSPACE_PATHS.analytics, icon: Sparkles },
  { id: "widget", label: "Widget-Designer", href: WORKSPACE_PATHS.widget, icon: Sliders, adminOnly: true },
  { id: "settings", label: "Organisation", href: WORKSPACE_PATHS.settings, icon: Settings, adminOnly: true },
  { id: "profile", label: "Profil-Einstellungen", href: WORKSPACE_PATHS.profile, icon: UserCheck },
];

export function dashboardNavigation(
  administration: boolean,
): readonly NavigationItem[] {
  return NAVIGATION.filter((item) =>
    administration ? item.adminOnly || item.id === "profile" : !item.adminOnly,
  );
}
