import {
  type ConfigurableOrganizationRole,
  CONFIGURABLE_ORGANIZATION_ROLES,
  DEFAULT_ROLE_PERMISSIONS,
  normalizePermissions,
  ORGANIZATION_PERMISSIONS,
  type OrganizationPermission,
  PERMISSION_CATALOG,
} from "@relvona/contracts/rbac";
import { and, eq } from "drizzle-orm";
import { TtlCache } from "../core/cache.js";
import { db } from "../db/index.js";
import { organizationRolePolicies } from "../db/schema.js";

export {
  CONFIGURABLE_ORGANIZATION_ROLES,
  type ConfigurableOrganizationRole,
  DEFAULT_ROLE_PERMISSIONS,
  normalizePermissions,
  ORGANIZATION_PERMISSIONS,
  type OrganizationPermission,
  PERMISSION_CATALOG,
};

const allPermissions = [...ORGANIZATION_PERMISSIONS];
const rolePermissionsCache = new TtlCache<OrganizationPermission[]>(
  "org-rbac",
  30_000,
  5_000,
);

export function invalidateOrganizationRbacCache(organizationId?: string): void {
  rolePermissionsCache.invalidate(
    organizationId ? `${organizationId}:*` : undefined,
  );
}

export async function permissionsForRole(
  organizationId: string,
  role: string,
): Promise<OrganizationPermission[]> {
  if (role === "owner") return allPermissions;
  if (
    !CONFIGURABLE_ORGANIZATION_ROLES.includes(
      role as ConfigurableOrganizationRole,
    )
  ) {
    return [];
  }
  const cacheKey = `${organizationId}:${role}`;
  return rolePermissionsCache.getOrLoad(cacheKey, async () => {
    const [policy] = await db
      .select({ permissions: organizationRolePolicies.permissions })
      .from(organizationRolePolicies)
      .where(
        and(
          eq(organizationRolePolicies.organizationId, organizationId),
          eq(organizationRolePolicies.role, role),
        ),
      )
      .limit(1);
    return (
      normalizePermissions(policy?.permissions) || [
        ...DEFAULT_ROLE_PERMISSIONS[role as ConfigurableOrganizationRole],
      ]
    );
  });
}

export async function policiesForOrganization(organizationId: string) {
  const rows = await db
    .select({
      role: organizationRolePolicies.role,
      permissions: organizationRolePolicies.permissions,
    })
    .from(organizationRolePolicies)
    .where(eq(organizationRolePolicies.organizationId, organizationId));
  const stored = new Map(
    rows.map((row) => [row.role, normalizePermissions(row.permissions)]),
  );
  return Object.fromEntries(
    CONFIGURABLE_ORGANIZATION_ROLES.map((role) => [
      role,
      stored.get(role) || [...DEFAULT_ROLE_PERMISSIONS[role]],
    ]),
  );
}
