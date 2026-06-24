import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Loader2, Plus, Trash2, Building2 } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import membershipService, { Membership } from '@/services/membershipService';
import { organizationsApi } from '@/services/organizations';

interface Props {
  userId: string;
  userName: string;
  open: boolean;
  onOpenChange: (v: boolean) => void;
  isPlatformAdmin: boolean;
}

const ROLES = ['org_admin', 'branch_admin', 'accountant', 'teacher', 'staff', 'parent'];

export default function MembershipManagerDialog({ userId, userName, open, onOpenChange, isPlatformAdmin }: Props) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [addOrg, setAddOrg] = useState('');
  const [addRole, setAddRole] = useState('teacher');

  const { data, isLoading } = useQuery({
    queryKey: ['memberships', userId],
    queryFn: () => membershipService.getForUser(userId),
    enabled: open,
  });
  const memberships: Membership[] = data?.data?.memberships || [];
  const homeOrgName: string = data?.data?.homeOrganizationName || '';

  // Organizations list (platform admin can pick any org to add a membership in)
  const orgsQ = useQuery({
    queryKey: ['orgs-for-membership'],
    queryFn: () => organizationsApi.getOrganizations(),
    enabled: open && isPlatformAdmin,
  });
  const orgs: any[] = orgsQ.data?.data || [];
  const existingOrgIds = new Set(memberships.map((m) => m.organizationId));

  const create = useMutation({
    mutationFn: () => membershipService.create(userId, { organizationId: addOrg, role: addRole }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['memberships', userId] }); toast({ title: 'Membership added' }); setAddOrg(''); },
    onError: (e: any) => toast({ title: 'Error', description: e?.response?.data?.message || 'Failed', variant: 'destructive' }),
  });
  const updateRole = useMutation({
    mutationFn: ({ id, role }: { id: string; role: string }) => membershipService.update(id, { role }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['memberships', userId] }); toast({ title: 'Updated' }); },
    onError: (e: any) => toast({ title: 'Error', description: e?.response?.data?.message || 'Failed', variant: 'destructive' }),
  });
  const remove = useMutation({
    mutationFn: (id: string) => membershipService.remove(id),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['memberships', userId] }); toast({ title: 'Removed' }); },
    onError: (e: any) => toast({ title: 'Error', description: e?.response?.data?.message || 'Failed', variant: 'destructive' }),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader><DialogTitle className="flex items-center gap-2"><Building2 className="h-5 w-5" /> Organization Access — {userName}</DialogTitle></DialogHeader>
        <div className="space-y-4">
          <div>
            <p className="text-xs text-muted-foreground mb-1">Home organization</p>
            <Badge variant="secondary">{homeOrgName || '—'}</Badge>
          </div>

          <div className="space-y-2">
            <p className="text-xs text-muted-foreground">Additional memberships</p>
            {isLoading ? (
              <div className="flex justify-center py-4"><Loader2 className="h-5 w-5 animate-spin" /></div>
            ) : memberships.filter((m) => !m.isHome).length === 0 ? (
              <p className="text-sm text-muted-foreground">No additional organizations.</p>
            ) : (
              <div className="space-y-2">
                {memberships.filter((m) => !m.isHome).map((m) => (
                  <div key={m._id} className="flex items-center gap-2 rounded-md border px-3 py-2">
                    <div className="flex-1 text-sm">
                      <div className="font-medium">{m.organizationName}</div>
                      <div className="text-xs text-muted-foreground">{m.organizationCode}</div>
                    </div>
                    <Select value={m.role} onValueChange={(v) => updateRole.mutate({ id: m._id, role: v })}>
                      <SelectTrigger className="w-[140px] h-8"><SelectValue /></SelectTrigger>
                      <SelectContent>{ROLES.map((r) => <SelectItem key={r} value={r}>{r}</SelectItem>)}</SelectContent>
                    </Select>
                    <Button size="icon" variant="ghost" onClick={() => remove.mutate(m._id)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {isPlatformAdmin && (
            <div className="space-y-2 border-t pt-3">
              <Label className="text-xs">Grant access to another organization</Label>
              <div className="flex items-center gap-2">
                <Select value={addOrg} onValueChange={setAddOrg}>
                  <SelectTrigger className="flex-1"><SelectValue placeholder="Select organization" /></SelectTrigger>
                  <SelectContent>
                    {orgs.filter((o) => !existingOrgIds.has(o._id)).map((o) => (
                      <SelectItem key={o._id} value={o._id}>{o.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Select value={addRole} onValueChange={setAddRole}>
                  <SelectTrigger className="w-[140px]"><SelectValue /></SelectTrigger>
                  <SelectContent>{ROLES.map((r) => <SelectItem key={r} value={r}>{r}</SelectItem>)}</SelectContent>
                </Select>
                <Button size="icon" disabled={!addOrg || create.isPending} onClick={() => create.mutate()}>
                  {create.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                </Button>
              </div>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
