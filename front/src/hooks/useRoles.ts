import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { roleService, RolePayload } from '@/services/roleService';

export const useRoleRegistry = () =>
  useQuery({
    queryKey: ['roles', 'registry'],
    queryFn: async () => (await roleService.getRegistry()).data,
    staleTime: 5 * 60 * 1000,
  });

export const useRoles = (organizationId?: string, enabled = true) =>
  useQuery({
    queryKey: ['roles', { organizationId }],
    queryFn: async () => (await roleService.getRoles(organizationId)).data,
    enabled,
  });

export const useRoleUsers = (roleId?: string) =>
  useQuery({
    queryKey: ['roles', roleId, 'users'],
    queryFn: async () => (await roleService.getRoleUsers(roleId!)).data,
    enabled: !!roleId,
  });

export const useCreateRole = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (payload: RolePayload) => (await roleService.createRole(payload)).data,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['roles'] }),
  });
};

export const useUpdateRole = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...payload }: Partial<RolePayload> & { id: string }) =>
      (await roleService.updateRole(id, payload)).data,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['roles'] });
      queryClient.invalidateQueries({ queryKey: ['users'] });
    },
  });
};

export const useDuplicateRole = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, name, organizationId }: { id: string; name?: string; organizationId?: string }) =>
      (await roleService.duplicateRole(id, name, organizationId)).data,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['roles'] }),
  });
};

export const useDeleteRole = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => (await roleService.deleteRole(id)).data,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['roles'] }),
  });
};
