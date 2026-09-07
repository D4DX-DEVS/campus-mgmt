import { useMemo, useState } from 'react';
import { AppLayout } from '@/components/layout/AppLayout';
import { PageHeader } from '@/components/layout/PageHeader';
import { StatCard, StatGrid } from '@/components/common/StatCard';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription,
} from '@/components/ui/dialog';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useToast } from '@/hooks/use-toast';
import { useConfirmation } from '@/hooks/useConfirmation';
import { BulkActionBar } from '@/components/ui/bulk-action-bar';
import { useRowSelection } from '@/hooks/useRowSelection';
import { useAuth } from '@/contexts/AuthContext';
import { useOrganizations } from '@/hooks/useOrganizations';
import {
  useRoles, useRoleRegistry, useRoleUsers,
  useCreateRole, useUpdateRole, useDuplicateRole, useDeleteRole,
} from '@/hooks/useRoles';
import { Role, BaseRole, Permission, PermissionModuleDef } from '@/types';
import {
  ShieldCheck, Shield, Plus, Copy, Pencil, Trash2, Users, Lock,
  Loader2, Search, Eye,
} from 'lucide-react';

const ACTIONS = ['create', 'read', 'update', 'delete'] as const;
const ACTION_LABELS: Record<(typeof ACTIONS)[number], string> = {
  create: 'Create',
  read: 'View',
  update: 'Edit',
  delete: 'Delete',
};

const BASE_ROLE_COLORS: Record<string, string> = {
  org_admin: 'bg-purple-50 text-purple-700',
  branch_admin: 'bg-red-50 text-red-700',
  accountant: 'bg-emerald-50 text-emerald-700',
  teacher: 'bg-blue-50 text-blue-700',
  staff: 'bg-amber-50 text-amber-700',
  student: 'bg-sky-50 text-sky-700',
  parent: 'bg-pink-50 text-pink-700',
};

interface RoleFormState {
  name: string;
  description: string;
  baseRole: BaseRole;
  permissions: Permission[];
}

const EMPTY_FORM: RoleFormState = {
  name: '',
  description: '',
  baseRole: 'staff',
  permissions: [],
};

const RoleManagement = () => {
  const { toast } = useToast();
  const { confirm, ConfirmationComponent } = useConfirmation();
  const { user: currentUser } = useAuth();
  const isPlatformAdmin = currentUser?.role === 'platform_admin';

  // Platform admins pick the org whose roles they're managing
  const { data: organizationsResponse } = useOrganizations(isPlatformAdmin);
  const organizations = organizationsResponse?.data || [];
  const [selectedOrgId, setSelectedOrgId] = useState<string>('');
  const effectiveOrgId = isPlatformAdmin ? selectedOrgId : undefined;

  const { data: rolesResponse, isLoading } = useRoles(
    effectiveOrgId || undefined,
    !isPlatformAdmin || !!selectedOrgId
  );
  const { data: registryResponse } = useRoleRegistry();
  const roles: Role[] = rolesResponse?.data || [];
  const registry = registryResponse?.data;

  const createRole = useCreateRole();
  const updateRole = useUpdateRole();
  const duplicateRole = useDuplicateRole();
  const deleteRole = useDeleteRole();

  const [search, setSearch] = useState('');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingRole, setEditingRole] = useState<Role | null>(null);
  const [viewingRole, setViewingRole] = useState<Role | null>(null);
  const [usersRole, setUsersRole] = useState<Role | null>(null);
  const [form, setForm] = useState<RoleFormState>(EMPTY_FORM);

  const { data: roleUsersResponse, isLoading: usersLoading } = useRoleUsers(
    usersRole?._id
  );
  const roleUsers = roleUsersResponse?.data || [];

  const filteredRoles = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return roles;
    return roles.filter(
      (r) =>
        r.name.toLowerCase().includes(q) ||
        (r.description || '').toLowerCase().includes(q)
    );
  }, [roles, search]);

  const systemRoles = filteredRoles.filter((r) => r.isSystem);
  const customRoles = filteredRoles.filter((r) => !r.isSystem);

  const modulesByCategory = useMemo(() => {
    const map = new Map<string, PermissionModuleDef[]>();
    for (const mod of registry?.modules || []) {
      const list = map.get(mod.category) || [];
      list.push(mod);
      map.set(mod.category, list);
    }
    return map;
  }, [registry]);

  const adminBaseRole = ['org_admin', 'branch_admin'].includes(form.baseRole);

  // ── Permission matrix helpers ──────────────────────────────────────────

  const hasAction = (module: string, action: string) =>
    form.permissions.some((p) => p.module === module && p.actions.includes(action as any));

  const toggleAction = (module: string, action: string, checked: boolean) => {
    setForm((prev) => {
      const next = prev.permissions.map((p) => ({ ...p, actions: [...p.actions] }));
      const idx = next.findIndex((p) => p.module === module);
      if (checked) {
        if (idx >= 0) {
          if (!next[idx].actions.includes(action as any)) next[idx].actions.push(action as any);
        } else {
          next.push({ module, actions: [action as any] });
        }
      } else if (idx >= 0) {
        next[idx].actions = next[idx].actions.filter((a) => a !== action);
        if (next[idx].actions.length === 0) next.splice(idx, 1);
      }
      return { ...prev, permissions: next };
    });
  };

  const moduleFullySelected = (module: string) => {
    const p = form.permissions.find((pp) => pp.module === module);
    return !!p && ACTIONS.every((a) => p.actions.includes(a));
  };

  const toggleModuleAll = (module: string, checked: boolean) => {
    setForm((prev) => {
      const next = prev.permissions.filter((p) => p.module !== module);
      if (checked) next.push({ module, actions: [...ACTIONS] as any[] });
      return { ...prev, permissions: next };
    });
  };

  // ── Dialog open/close ──────────────────────────────────────────────────

  const openCreate = () => {
    setEditingRole(null);
    setForm(EMPTY_FORM);
    setDialogOpen(true);
  };

  const openEdit = (role: Role) => {
    setEditingRole(role);
    setForm({
      name: role.name,
      description: role.description || '',
      baseRole: role.baseRole,
      permissions: (role.permissions || []).map((p) => ({ ...p, actions: [...p.actions] })),
    });
    setDialogOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) {
      toast({ title: 'Validation Error', description: 'Please enter a role name.', variant: 'destructive' });
      return;
    }
    if (isPlatformAdmin && !selectedOrgId && !editingRole) {
      toast({ title: 'Validation Error', description: 'Select an organization first.', variant: 'destructive' });
      return;
    }
    try {
      const payload = {
        name: form.name.trim(),
        description: form.description.trim(),
        baseRole: form.baseRole,
        permissions: adminBaseRole ? [] : form.permissions,
        ...(isPlatformAdmin && selectedOrgId ? { organizationId: selectedOrgId } : {}),
      };
      if (editingRole) {
        await updateRole.mutateAsync({ id: editingRole._id, ...payload });
        toast({ title: 'Role updated', description: 'Changes apply to all assigned users immediately.' });
      } else {
        await createRole.mutateAsync(payload);
        toast({ title: 'Role created successfully' });
      }
      setDialogOpen(false);
    } catch (error: any) {
      toast({
        title: 'Error',
        description: error.response?.data?.message || "Couldn't save the role. Please try again.",
        variant: 'destructive',
      });
    }
  };

  const handleDuplicate = async (role: Role) => {
    if (isPlatformAdmin && !selectedOrgId) {
      toast({ title: 'Select an organization', description: 'Choose which organization receives the copy.', variant: 'destructive' });
      return;
    }
    try {
      const created = await duplicateRole.mutateAsync({
        id: role._id,
        ...(isPlatformAdmin && selectedOrgId ? { organizationId: selectedOrgId } : {}),
      });
      toast({ title: 'Role duplicated', description: 'You can now customize the copy.' });
      const newRole = (created as any)?.data;
      if (newRole) openEdit(newRole);
    } catch (error: any) {
      toast({
        title: 'Error',
        description: error.response?.data?.message || "Couldn't duplicate the role. Please try again.",
        variant: 'destructive',
      });
    }
  };

  const handleDelete = (role: Role) => {
    confirm(
      {
        title: 'Delete Role',
        description: `Are you sure you want to delete "${role.name}"? This action cannot be undone.`,
        confirmText: 'Delete',
        variant: 'destructive',
      },
      async () => {
        try {
          await deleteRole.mutateAsync(role._id);
          toast({ title: 'Role deleted successfully' });
        } catch (error: any) {
          toast({
            title: 'Error',
            description: error.response?.data?.message || "Couldn't delete the role. Please try again.",
            variant: 'destructive',
          });
        }
      }
    );
  };

  // Multi-select applies to custom roles only (system roles can't be deleted).
  const selection = useRowSelection<any>((r: any) => r._id);
  const handleBulkDelete = () => {
    confirm(
      { title: 'Delete Roles', description: `Delete ${selection.count} selected custom role(s)? This action cannot be undone.`, confirmText: 'Delete', variant: 'destructive' },
      async () => {
        for (const id of selection.selectedKeys) {
          await deleteRole.mutateAsync(id);
        }
        selection.clear();
      }
    );
  };

  // ── Renderers ──────────────────────────────────────────────────────────

  const baseRoleLabel = (value: string) =>
    registry?.baseRoles.find((b) => b.value === value)?.label || value;

  const permissionSummary = (role: Role) => {
    if (['org_admin', 'branch_admin'].includes(role.baseRole)) return 'Full access';
    const count = (role.permissions || []).length;
    return count === 0 ? 'Portal access' : `${count} module${count === 1 ? '' : 's'}`;
  };

  const renderRoleCard = (role: Role) => (
    <Card key={role._id} className="rounded-xl border shadow-sm transition-all duration-200 hover:shadow-md">
      <CardContent className="p-5">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2">
            {!role.isSystem && (
              <Checkbox
                checked={selection.isSelected(role)}
                onCheckedChange={() => selection.toggle(role)}
                onClick={(e) => e.stopPropagation()}
                aria-label="Select role"
              />
            )}
            <span className={`flex h-8 w-8 items-center justify-center rounded-lg ${role.isSystem ? 'bg-indigo-50 text-indigo-600' : 'bg-emerald-50 text-emerald-600'}`}>
              {role.isSystem ? <Lock className="h-4 w-4" /> : <ShieldCheck className="h-4 w-4" />}
            </span>
            <div>
              <p className="font-semibold leading-tight">{role.name}</p>
              <Badge variant="secondary" className={`mt-1 text-[11px] font-medium ${BASE_ROLE_COLORS[role.baseRole] || ''}`}>
                {baseRoleLabel(role.baseRole)}
              </Badge>
            </div>
          </div>
          {role.isSystem && (
            <Badge variant="outline" className="text-[10px] uppercase tracking-wide text-muted-foreground">
              System
            </Badge>
          )}
        </div>

        <p className="mt-3 line-clamp-2 min-h-[2.5rem] text-sm text-muted-foreground">
          {role.description || 'No description'}
        </p>

        <div className="mt-3 flex items-center justify-between text-xs text-muted-foreground">
          <span>{permissionSummary(role)}</span>
          <button
            type="button"
            onClick={() => setUsersRole(role)}
            className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 hover:bg-muted hover:text-foreground"
          >
            <Users className="h-3.5 w-3.5" />
            {role.assignedUserCount ?? 0} user{(role.assignedUserCount ?? 0) === 1 ? '' : 's'}
          </button>
        </div>

        <div className="mt-4 flex items-center gap-1.5 border-t pt-3">
          {role.isSystem ? (
            <>
              <Button variant="outline" size="sm" className="h-8 flex-1" onClick={() => setViewingRole(role)}>
                <Eye className="mr-1.5 h-3.5 w-3.5" /> View
              </Button>
              <Button variant="outline" size="sm" className="h-8 flex-1" onClick={() => handleDuplicate(role)}>
                <Copy className="mr-1.5 h-3.5 w-3.5" /> Customize
              </Button>
            </>
          ) : (
            <>
              <Button variant="outline" size="sm" className="h-8 flex-1" onClick={() => openEdit(role)}>
                <Pencil className="mr-1.5 h-3.5 w-3.5" /> Edit
              </Button>
              <Button variant="outline" size="sm" className="h-8 flex-1" onClick={() => handleDuplicate(role)}>
                <Copy className="mr-1.5 h-3.5 w-3.5" /> Duplicate
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="h-8 px-2.5 text-destructive hover:bg-destructive/10 hover:text-destructive"
                onClick={() => handleDelete(role)}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </>
          )}
        </div>
      </CardContent>
    </Card>
  );

  const renderPermissionMatrix = (
    permissions: Permission[],
    readOnly: boolean
  ) => (
    <div className="space-y-4">
      {(registry?.categories || []).map((cat) => {
        const mods = modulesByCategory.get(cat.key) || [];
        if (mods.length === 0) return null;
        return (
          <div key={cat.key}>
            <p className="mb-1.5 text-xs font-medium uppercase tracking-wide text-muted-foreground">
              {cat.label}
            </p>
            <div className="overflow-x-auto rounded-lg border">
              <table className="w-full min-w-[420px] text-sm">
                <thead>
                  <tr className="border-b bg-muted/50 text-xs text-muted-foreground">
                    <th className="px-3 py-2 text-left font-medium">Module</th>
                    {ACTIONS.map((a) => (
                      <th key={a} className="w-16 px-2 py-2 text-center font-medium">{ACTION_LABELS[a]}</th>
                    ))}
                    {!readOnly && <th className="w-14 px-2 py-2 text-center font-medium">All</th>}
                  </tr>
                </thead>
                <tbody>
                  {mods.map((mod) => {
                    const perm = permissions.find((p) => p.module === mod.module);
                    return (
                      <tr key={mod.module} className="border-b last:border-0">
                        <td className="px-3 py-2">
                          <span className="font-medium">{mod.label}</span>
                          {mod.description && (
                            <span className="ml-1.5 hidden text-xs text-muted-foreground sm:inline">
                              — {mod.description}
                            </span>
                          )}
                        </td>
                        {ACTIONS.map((a) => (
                          <td key={a} className="px-2 py-2 text-center">
                            {readOnly ? (
                              perm?.actions.includes(a) ? (
                                <span className="text-emerald-600">✓</span>
                              ) : (
                                <span className="text-muted-foreground/40">—</span>
                              )
                            ) : (
                              <Checkbox
                                checked={hasAction(mod.module, a)}
                                onCheckedChange={(c) => toggleAction(mod.module, a, !!c)}
                              />
                            )}
                          </td>
                        ))}
                        {!readOnly && (
                          <td className="px-2 py-2 text-center">
                            <Checkbox
                              checked={moduleFullySelected(mod.module)}
                              onCheckedChange={(c) => toggleModuleAll(mod.module, !!c)}
                            />
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        );
      })}
    </div>
  );

  const totalAssigned = roles.reduce((sum, r) => sum + (r.assignedUserCount || 0), 0);
  const needsOrgSelection = isPlatformAdmin && !selectedOrgId;

  return (
    <AppLayout>
      <div className="space-y-6">
        <PageHeader
          title="Roles & Permissions"
          subtitle="Default system roles plus custom roles for your organization — control exactly what each role can see and do"
          icon={Shield}
        >
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            {isPlatformAdmin && (
              <Select value={selectedOrgId} onValueChange={setSelectedOrgId}>
                <SelectTrigger className="w-full rounded-lg sm:w-56">
                  <SelectValue placeholder="Select organization" />
                </SelectTrigger>
                <SelectContent>
                  {organizations.map((org: any) => (
                    <SelectItem key={org._id || org.id} value={org._id || org.id}>
                      {org.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
            <Button onClick={openCreate} disabled={needsOrgSelection}>
              <Plus className="mr-2 h-4 w-4" /> New Role
            </Button>
          </div>
        </PageHeader>

        {!needsOrgSelection && (
          <StatGrid>
            <StatCard label="System Roles" value={systemRoles.length} icon={Lock} tone="indigo" sub="Platform defaults — read-only" />
            <StatCard label="Custom Roles" value={customRoles.length} icon={ShieldCheck} tone="green" sub="Created by your organization" />
            <StatCard label="Assigned Users" value={totalAssigned} icon={Users} tone="blue" sub="Users with a role template" />
          </StatGrid>
        )}

        {needsOrgSelection ? (
          <Card className="rounded-xl border">
            <CardContent className="flex flex-col items-center justify-center gap-2 py-16 text-center">
              <Shield className="h-8 w-8 text-muted-foreground/50" />
              <p className="text-sm text-muted-foreground">
                Select an organization above to manage its roles.
              </p>
            </CardContent>
          </Card>
        ) : isLoading ? (
          <div className="flex items-center justify-center py-16">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        ) : (
          <>
            <div className="relative max-w-md">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Search roles..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="rounded-lg pl-9"
              />
            </div>

            {customRoles.length > 0 && (
              <section className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                    Custom Roles
                  </h2>
                  <div className="flex items-center gap-2">
                    <Checkbox
                      checked={selection.allSelected(customRoles)}
                      onCheckedChange={() => selection.toggleAll(customRoles)}
                      aria-label="Select all custom roles"
                    />
                    <span className="text-xs text-muted-foreground">Select all</span>
                  </div>
                </div>
                <BulkActionBar count={selection.count} onClear={selection.clear}>
                  <Button size="sm" variant="destructive" className="h-7 gap-1" onClick={handleBulkDelete}>
                    <Trash2 className="h-3.5 w-3.5" /> Delete
                  </Button>
                </BulkActionBar>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                  {customRoles.map(renderRoleCard)}
                </div>
              </section>
            )}

            <section className="space-y-3">
              <h2 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                Default System Roles
              </h2>
              {systemRoles.length === 0 ? (
                <p className="py-8 text-center text-sm text-muted-foreground">
                  No roles found. New roles will appear here once created.
                </p>
              ) : (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                  {systemRoles.map(renderRoleCard)}
                </div>
              )}
            </section>
          </>
        )}
      </div>

      {/* ── Create / Edit dialog ─────────────────────────────────────── */}
      <Dialog open={dialogOpen} onOpenChange={(open) => { if (!open) setDialogOpen(false); }}>
        <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingRole ? `Edit Role — ${editingRole.name}` : 'Create Custom Role'}</DialogTitle>
            <DialogDescription>
              {editingRole
                ? 'Changes apply immediately to every user assigned to this role.'
                : 'Define a reusable permission set you can assign to any user.'}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="role-name">Role Name *</Label>
                <Input
                  id="role-name"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="e.g. Sports Coordinator"
                  maxLength={60}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label>Access Level *</Label>
                <Select
                  value={form.baseRole}
                  onValueChange={(v) => setForm({ ...form, baseRole: v as BaseRole })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {(registry?.baseRoles || []).map((b) => (
                      <SelectItem key={b.value} value={b.value}>
                        {b.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground">
                  {registry?.baseRoles.find((b) => b.value === form.baseRole)?.description}
                </p>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="role-desc">Description</Label>
              <Textarea
                id="role-desc"
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="What is this role responsible for?"
                maxLength={300}
                rows={2}
              />
            </div>

            {adminBaseRole ? (
              <div className="rounded-lg border bg-muted/50 p-4 text-sm text-muted-foreground">
                <Lock className="mb-1 h-4 w-4" />
                Admin access levels automatically include every module — no per-module permissions needed.
              </div>
            ) : ['student', 'parent'].includes(form.baseRole) ? (
              <div className="rounded-lg border bg-muted/50 p-4 text-sm text-muted-foreground">
                Portal roles use the {form.baseRole} portal experience; module permissions are not applicable.
              </div>
            ) : (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label>Module Permissions</Label>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-7 text-xs"
                    onClick={() => setForm({ ...form, permissions: [] })}
                  >
                    Clear all
                  </Button>
                </div>
                {renderPermissionMatrix(form.permissions, false)}
              </div>
            )}

            <div className="flex justify-end gap-2 border-t pt-4">
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={createRole.isPending || updateRole.isPending}>
                {(createRole.isPending || updateRole.isPending) && (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                )}
                {editingRole ? 'Save Changes' : 'Create Role'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* ── View system role dialog ──────────────────────────────────── */}
      <Dialog open={!!viewingRole} onOpenChange={(open) => { if (!open) setViewingRole(null); }}>
        <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Lock className="h-4 w-4 text-muted-foreground" /> {viewingRole?.name}
            </DialogTitle>
            <DialogDescription>
              {viewingRole?.description} System roles are read-only — use Customize to make an editable copy.
            </DialogDescription>
          </DialogHeader>
          {viewingRole && (
            <Tabs defaultValue="permissions">
              <TabsList>
                <TabsTrigger value="permissions">Permissions</TabsTrigger>
              </TabsList>
              <TabsContent value="permissions" className="pt-2">
                <div className="mb-3 flex items-center gap-2 text-sm">
                  <span className="text-muted-foreground">Access level:</span>
                  <Badge variant="secondary" className={BASE_ROLE_COLORS[viewingRole.baseRole] || ''}>
                    {baseRoleLabel(viewingRole.baseRole)}
                  </Badge>
                </div>
                {['org_admin', 'branch_admin'].includes(viewingRole.baseRole) ? (
                  <p className="rounded-lg border bg-muted/50 p-4 text-sm text-muted-foreground">
                    This access level includes full access to every module.
                  </p>
                ) : ['student', 'parent'].includes(viewingRole.baseRole) ? (
                  <p className="rounded-lg border bg-muted/50 p-4 text-sm text-muted-foreground">
                    Portal role — access is limited to the {viewingRole.baseRole} portal.
                  </p>
                ) : (
                  renderPermissionMatrix(viewingRole.permissions || [], true)
                )}
              </TabsContent>
            </Tabs>
          )}
        </DialogContent>
      </Dialog>

      {/* ── Assigned users dialog ────────────────────────────────────── */}
      <Dialog open={!!usersRole} onOpenChange={(open) => { if (!open) setUsersRole(null); }}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Users with “{usersRole?.name}”</DialogTitle>
            <DialogDescription>Users currently assigned this role.</DialogDescription>
          </DialogHeader>
          {usersLoading ? (
            <div className="flex justify-center py-8">
              <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
            </div>
          ) : roleUsers.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              No users assigned yet. Assign this role from User Access.
            </p>
          ) : (
            <div className="max-h-80 space-y-2 overflow-y-auto">
              {roleUsers.map((u: any) => (
                <div key={u._id} className="flex items-center justify-between rounded-lg border px-3 py-2">
                  <div>
                    <p className="text-sm font-medium">{u.name}</p>
                    <p className="text-xs text-muted-foreground">{u.email}</p>
                  </div>
                  <Badge variant="secondary" className="text-xs">
                    {u.branchId?.name || '—'}
                  </Badge>
                </div>
              ))}
            </div>
          )}
        </DialogContent>
      </Dialog>

      <ConfirmationComponent />
    </AppLayout>
  );
};

export default RoleManagement;
