export const PLATFORM_ADMIN_ROLE = "PLATFORM_ADMIN" as const;

/** Platform roles are independent of tenant roles. Unknown values fail closed. */
export const PLATFORM_ROLES = [
  PLATFORM_ADMIN_ROLE,
  "PLATFORM_SUPPORT",
  "PLATFORM_AUDITOR",
] as const;
export type PlatformRole = (typeof PLATFORM_ROLES)[number];

export const PLATFORM_PERMISSIONS = [
  "platform.overview.view",
  "platform.organizations.view",
  "platform.organizations.manage",
  "platform.users.view",
  "platform.security.view",
  "platform.security.manage",
  "platform.support_sessions.manage",
] as const;
export type PlatformPermission = (typeof PLATFORM_PERMISSIONS)[number];

export const LIMITED_PLATFORM_ROLES = [
  "PLATFORM_SUPPORT",
  "PLATFORM_AUDITOR",
] as const;
export type LimitedPlatformRole = Exclude<
  PlatformRole,
  typeof PLATFORM_ADMIN_ROLE
>;

export const PLATFORM_ROLE_PERMISSIONS: Record<
  PlatformRole,
  readonly PlatformPermission[]
> = {
  PLATFORM_ADMIN: PLATFORM_PERMISSIONS,
  PLATFORM_SUPPORT: [
    "platform.overview.view",
    "platform.organizations.view",
    "platform.support_sessions.manage",
  ],
  PLATFORM_AUDITOR: [
    "platform.overview.view",
    "platform.organizations.view",
    "platform.users.view",
    "platform.security.view",
  ],
};

export function normalizePlatformRole(role: unknown): PlatformRole | null {
  return typeof role === "string" &&
    PLATFORM_ROLES.some((entry) => entry === role)
    ? (role as PlatformRole)
    : null;
}

export function platformPermissionsForRole(
  role: unknown,
): PlatformPermission[] {
  const normalized = normalizePlatformRole(role);
  return normalized ? [...PLATFORM_ROLE_PERMISSIONS[normalized]] : [];
}

export function isLimitedPlatformRole(
  role: unknown,
): role is LimitedPlatformRole {
  return LIMITED_PLATFORM_ROLES.some((entry) => entry === role);
}

export const ORGANIZATION_PERMISSIONS = [
  "organization.view",
  "organization.manage",
  "members.view",
  "members.manage",
  "roles.manage",
  "settings.view",
  "settings.manage",
  "conversations.view",
  "conversations.manage",
  "tickets.view",
  "tickets.manage",
  "customers.view",
  "customers.manage",
  "knowledge.view",
  "knowledge.manage",
  "assistants.view",
  "assistants.manage",
  "analytics.view",
  "analytics.manage",
  "scheduling.view",
  "scheduling.manage",
  "tools.view",
  "tools.manage",
  "integrations.view",
  "integrations.manage",
  "notifications.view",
  "notifications.manage",
  "storage.manage",
  "visitor_memory.view",
  "visitor_memory.manage",
  "webhooks.manage",
] as const;

export type OrganizationPermission = (typeof ORGANIZATION_PERMISSIONS)[number];
export type ConfigurableOrganizationRole = "admin" | "agent" | "viewer";
export const CONFIGURABLE_ORGANIZATION_ROLES: ConfigurableOrganizationRole[] = [
  "admin",
  "agent",
  "viewer",
];

const allOrganizationPermissions = [...ORGANIZATION_PERMISSIONS];

export const DEFAULT_ROLE_PERMISSIONS: Record<
  ConfigurableOrganizationRole,
  OrganizationPermission[]
> = {
  admin: allOrganizationPermissions.filter(
    (permission) => permission !== "roles.manage",
  ),
  agent: [
    "organization.view",
    "members.view",
    "settings.view",
    "conversations.view",
    "conversations.manage",
    "tickets.view",
    "tickets.manage",
    "customers.view",
    "knowledge.view",
    "assistants.view",
    "analytics.view",
    "scheduling.view",
    "scheduling.manage",
    "tools.view",
    "tools.manage",
    "integrations.view",
    "notifications.view",
    "notifications.manage",
    "visitor_memory.view",
  ],
  viewer: [
    "organization.view",
    "members.view",
    "settings.view",
    "conversations.view",
    "tickets.view",
    "customers.view",
    "knowledge.view",
    "assistants.view",
    "analytics.view",
    "scheduling.view",
    "tools.view",
    "integrations.view",
    "notifications.view",
    "visitor_memory.view",
  ],
};

export const PERMISSION_CATALOG: Array<{
  group: string;
  permissions: Array<{ id: OrganizationPermission; label: string }>;
}> = [
  {
    group: "Organisation",
    permissions: [
      { id: "organization.view", label: "Organisation ansehen" },
      { id: "organization.manage", label: "Organisation verwalten" },
      { id: "members.view", label: "Mitglieder ansehen" },
      { id: "members.manage", label: "Mitglieder und Einladungen verwalten" },
      { id: "roles.manage", label: "Rollen und Berechtigungen verwalten" },
      { id: "settings.view", label: "Einstellungen ansehen" },
      { id: "settings.manage", label: "Einstellungen ändern" },
    ],
  },
  {
    group: "Support",
    permissions: [
      { id: "conversations.view", label: "Unterhaltungen ansehen" },
      { id: "conversations.manage", label: "Unterhaltungen bearbeiten" },
      { id: "tickets.view", label: "Tickets ansehen" },
      { id: "tickets.manage", label: "Tickets bearbeiten" },
      { id: "customers.view", label: "Kunden ansehen" },
      { id: "customers.manage", label: "Kunden verwalten" },
    ],
  },
  {
    group: "KI und Wissen",
    permissions: [
      { id: "knowledge.view", label: "Wissensdaten ansehen" },
      { id: "knowledge.manage", label: "Wissensdaten verwalten" },
      { id: "assistants.view", label: "Assistenten ansehen" },
      { id: "assistants.manage", label: "Assistenten verwalten" },
      { id: "analytics.view", label: "Analysen ansehen" },
      {
        id: "analytics.manage",
        label: "Analysen und Wissenslücken bearbeiten",
      },
    ],
  },
  {
    group: "Automatisierung",
    permissions: [
      { id: "scheduling.view", label: "Terminplanung ansehen" },
      { id: "scheduling.manage", label: "Terminplanung verwalten" },
      { id: "tools.view", label: "Aktionen ansehen" },
      { id: "tools.manage", label: "Aktionen ausführen und freigeben" },
      { id: "integrations.view", label: "Integrationen ansehen" },
      { id: "integrations.manage", label: "Integrationen verwalten" },
      { id: "webhooks.manage", label: "Webhooks verwalten" },
    ],
  },
  {
    group: "Betrieb",
    permissions: [
      { id: "notifications.view", label: "Benachrichtigungen ansehen" },
      { id: "notifications.manage", label: "Benachrichtigungen verwalten" },
      { id: "storage.manage", label: "Speicher verwalten" },
      { id: "visitor_memory.view", label: "Besuchererinnerungen ansehen" },
      { id: "visitor_memory.manage", label: "Besuchererinnerungen löschen" },
    ],
  },
];

const permissionSet = new Set<string>(ORGANIZATION_PERMISSIONS);

export function normalizePermissions(
  value: unknown,
): OrganizationPermission[] | null {
  if (
    !Array.isArray(value) ||
    value.some(
      (permission) =>
        typeof permission !== "string" || !permissionSet.has(permission),
    )
  ) {
    return null;
  }
  return [...new Set(value)] as OrganizationPermission[];
}
