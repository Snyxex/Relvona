"use client";

import Link from "next/link";
import { CalendarDays, Globe, LogOut, Users, Workflow } from "lucide-react";
import {
  type DashboardTab,
  dashboardNavigation,
} from "@/lib/dashboard-navigation";

type SidebarOrg = {
  id: string;
  name: string;
  role?: string;
};

type SidebarUser = {
  name: string;
  email: string;
  avatarUrl?: string | null;
  systemRole?: string;
};

interface WorkspaceSidebarProps {
  administration: boolean;
  activeTab: DashboardTab;
  activeOrg: SidebarOrg | null;
  organizations: SidebarOrg[];
  user: SidebarUser;
  onSelectOrg: (org: SidebarOrg) => void;
  onSelectTab: (tab: DashboardTab) => void;
  onLogout: () => void;
}

export default function WorkspaceSidebar({
  administration,
  activeTab,
  activeOrg,
  organizations,
  user,
  onSelectOrg,
  onSelectTab,
  onLogout,
}: WorkspaceSidebarProps) {
  return (
    <aside className="rv-sidebar w-64 bg-slate-900 border-r border-slate-800 flex flex-col justify-between shrink-0">
      <div>
        <div className="p-4 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5 overflow-hidden">
            <div className="rv-brand-mark w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center font-bold text-white shrink-0">
              R
            </div>
            <div className="truncate">
              <h2 className="text-sm font-bold truncate text-white">Relvona</h2>
              <span className="text-[10px] bg-blue-950 text-blue-400 px-1.5 py-0.5 rounded font-mono border border-blue-800">
                {activeOrg?.role || "member"}
              </span>
            </div>
          </div>
        </div>

        {!administration && organizations.length > 1 && (
          <div className="px-3 py-2 border-b border-slate-800">
            <select
              className="w-full bg-slate-800 text-xs text-slate-200 border border-slate-700 rounded px-2 py-1 focus:outline-none"
              value={activeOrg?.id}
              onChange={(e) => {
                const selected = organizations.find(
                  (o) => o.id === e.target.value,
                );
                if (selected && selected.id !== activeOrg?.id) {
                  onSelectOrg(selected);
                }
              }}
            >
              {organizations.map((org) => (
                <option key={org.id} value={org.id}>
                  {org.name}
                </option>
              ))}
            </select>
          </div>
        )}

        <nav className="rv-main-nav p-3 space-y-1">
          {administration && (
            <Link href="/admin" className="block p-3 text-sm text-blue-400">
              Plattformverwaltung
            </Link>
          )}
          {!administration && user.systemRole === "superadmin" && (
            <Link href="/admin" className="block p-3 text-sm text-blue-400">
              Plattformverwaltung
            </Link>
          )}
          {dashboardNavigation(administration).map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            const className = `w-full flex items-center gap-3 px-3 py-2 rounded-lg text-xs font-medium transition-colors ${
              isActive
                ? "bg-blue-600 text-white font-semibold"
                : "text-slate-400 hover:bg-slate-800 hover:text-slate-200"
            }`;
            if (administration) {
              return (
                <button
                  type="button"
                  key={item.id}
                  onClick={() => onSelectTab(item.id)}
                  className={className}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            }
            return (
              <Link
                key={item.id}
                href={item.href}
                onClick={(event) => {
                  if (
                    event.metaKey ||
                    event.ctrlKey ||
                    event.shiftKey ||
                    event.altKey
                  ) {
                    return;
                  }
                  event.preventDefault();
                  onSelectTab(item.id);
                }}
                className={className}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
          {!administration && user.systemRole === "superadmin" && (
            <div className="rv-nav-secondary">
              <p>Workspace</p>
              <Link href="/admin/scheduling">
                <CalendarDays size={16} /> Termine
              </Link>
              <Link href="/admin/support-automations">
                <Workflow size={16} /> AI-Automationen
              </Link>
              <Link href="/admin/employees">
                <Users size={16} /> Mitarbeiter
              </Link>
              <Link href="/admin/integrations">
                <Globe size={16} /> Integrationen
              </Link>
            </div>
          )}
        </nav>
      </div>

      <div className="p-3 border-t border-slate-800 flex items-center justify-between">
        <div className="flex items-center gap-2 overflow-hidden">
          <div className="w-7 h-7 overflow-hidden rounded-full bg-slate-700 flex items-center justify-center font-bold text-xs">
            {user.avatarUrl ? (
              <img
                src={user.avatarUrl}
                alt=""
                className="h-full w-full object-cover"
              />
            ) : (
              user.name.charAt(0)
            )}
          </div>
          <div className="truncate">
            <p className="text-xs font-medium text-slate-200 truncate">
              {user.name}
            </p>
            <p className="text-[10px] text-slate-500 truncate">{user.email}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={onLogout}
          title="Abmelden"
          className="p-1.5 text-slate-400 hover:text-red-400 hover:bg-slate-800 rounded transition-colors"
        >
          <LogOut className="w-4 h-4" />
        </button>
      </div>
    </aside>
  );
}
