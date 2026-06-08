import { OrgMembership } from '../models/OrgMembership';
import { Organization } from '../models/Organization';
import { IUser, IPermission, UserRole } from '../types';

export interface AccessibleOrg {
  organizationId: string;
  name: string;
  code: string;
  logo?: string;
  role: UserRole;
  isHome: boolean;
}

const toId = (v: any): string | undefined => (v ? String(v) : undefined);

/**
 * Build the list of organizations a user can access:
 *   - their "home" organization (User.organizationId), plus
 *   - any active OrgMembership rows.
 * platform_admin users have no specific org (global access) and get an empty list.
 */
export async function getAccessibleOrgs(user: IUser): Promise<AccessibleOrg[]> {
  if (user.role === 'platform_admin') return [];

  const homeOrgId = toId(user.organizationId);
  const memberships = await OrgMembership.find({ userId: user._id, status: 'active' }).lean();

  const orgIds = new Set<string>();
  if (homeOrgId) orgIds.add(homeOrgId);
  for (const m of memberships) {
    const id = toId(m.organizationId);
    if (id) orgIds.add(id);
  }
  if (orgIds.size === 0) return [];

  const orgs = await Organization.find({ _id: { $in: Array.from(orgIds) } })
    .select('name code logo')
    .lean();
  const orgMap = new Map(orgs.map((o: any) => [String(o._id), o]));

  const roleFor = (orgId: string): UserRole => {
    if (orgId === homeOrgId) return user.role;
    const m = memberships.find((mm) => toId(mm.organizationId) === orgId);
    return (m?.role as UserRole) || user.role;
  };

  return Array.from(orgIds)
    .map((id) => {
      const o: any = orgMap.get(id);
      if (!o) return null;
      return {
        organizationId: id,
        name: o.name,
        code: o.code,
        logo: o.logo,
        role: roleFor(id),
        isHome: id === homeOrgId,
      } as AccessibleOrg;
    })
    .filter((x): x is AccessibleOrg => x !== null);
}

export interface ActiveContext {
  organizationId?: string;
  role: UserRole;
  branchId?: string;
  permissions: IPermission[];
}

/**
 * Resolve the effective org context for a user given a requested active org id.
 * Returns null if the user is not allowed to access that org.
 * If the requested org is the user's home org (or not provided), the user's own
 * fields are used unchanged (full backward compatibility, no extra query).
 */
export async function resolveActiveContext(
  user: IUser,
  activeOrgId?: string
): Promise<ActiveContext | null> {
  const homeOrgId = toId(user.organizationId);

  // No requested org, or it matches the home org -> use the user document as-is.
  if (!activeOrgId || activeOrgId === homeOrgId) {
    return {
      organizationId: homeOrgId,
      role: user.role,
      branchId: toId(user.branchId),
      permissions: user.permissions || [],
    };
  }

  // Requested a different org -> must have an active membership.
  const membership = await OrgMembership.findOne({
    userId: user._id,
    organizationId: activeOrgId,
    status: 'active',
  }).lean();

  if (!membership) return null;

  return {
    organizationId: toId(membership.organizationId),
    role: (membership.role as UserRole) || user.role,
    branchId: toId(membership.branchId),
    permissions: (membership.permissions as IPermission[]) || [],
  };
}
