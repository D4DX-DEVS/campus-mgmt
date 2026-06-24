import { apiClient } from '@/lib/api';
import { Role, RoleRegistry, Permission, BaseRole, User } from '@/types';

export interface RolePayload {
  name: string;
  description?: string;
  baseRole: BaseRole;
  permissions: Permission[];
  status?: 'active' | 'inactive';
  organizationId?: string; // platform_admin only
}

export const roleService = {
  /** Permission matrix metadata (categories, modules, base roles) */
  getRegistry: () => apiClient.get<RoleRegistry>('/roles/registry'),

  /** All roles visible to the caller (system + org custom), with user counts */
  getRoles: (organizationId?: string) =>
    apiClient.get<Role[]>('/roles', organizationId ? { organizationId } : undefined),

  /** Single role */
  getRole: (id: string) => apiClient.get<Role>(`/roles/${id}`),

  /** Users currently assigned to a role */
  getRoleUsers: (id: string) => apiClient.get<User[]>(`/roles/${id}/users`),

  /** Create a custom role */
  createRole: (payload: RolePayload) => apiClient.post<Role>('/roles', payload),

  /** Update a custom role (system roles are read-only) */
  updateRole: (id: string, payload: Partial<RolePayload>) =>
    apiClient.put<Role>(`/roles/${id}`, payload),

  /** Duplicate a role (e.g. customize a system template) */
  duplicateRole: (id: string, name?: string, organizationId?: string) =>
    apiClient.post<Role>(`/roles/${id}/duplicate`, { name, ...(organizationId ? { organizationId } : {}) }),

  /** Delete a custom role */
  deleteRole: (id: string) => apiClient.delete(`/roles/${id}`),
};
