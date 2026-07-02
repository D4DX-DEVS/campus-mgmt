import { useState } from 'react';
import { AppLayout } from '@/components/layout/AppLayout';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Checkbox } from '@/components/ui/checkbox';
import { BulkActionBar } from '@/components/ui/bulk-action-bar';
import { useRowSelection } from '@/hooks/useRowSelection';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Loader2, ArrowLeft, Trash2, Eye, GraduationCap, Inbox } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { useToast } from '@/hooks/use-toast';
import { useConfirmation } from '@/hooks/useConfirmation';
import { StatusChip } from '@/components/common/StatusChip';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useParams, useNavigate } from 'react-router-dom';
import { formService, FormResponse } from '@/services/formService';
import { useBranchContext } from '@/contexts/BranchContext';

const LEAD_STATUSES = ['new', 'contacted', 'qualified', 'converted', 'rejected', 'spam'];
const statusColors: Record<string, string> = {
  new: 'bg-blue-50 text-blue-700',
  contacted: 'bg-amber-50 text-amber-700',
  qualified: 'bg-purple-50 text-purple-700',
  converted: 'bg-green-50 text-green-700',
  rejected: 'bg-red-50 text-red-700',
  spam: 'bg-gray-100 text-gray-500',
};

export default function FormResponses() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const { toast } = useToast();
  const { confirm, ConfirmationComponent } = useConfirmation();
  const queryClient = useQueryClient();
  const { selectedBranchId } = useBranchContext();
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');
  const [detail, setDetail] = useState<FormResponse | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['form-responses', id, statusFilter, search, selectedBranchId],
    queryFn: () => formService.getResponses(id, { status: statusFilter || undefined, search: search || undefined, limit: 200 }),
    enabled: !!id,
  });
  const rows: FormResponse[] = data?.data || [];
  const counts: Record<string, number> = data?.meta?.counts || {};
  const formMeta = data?.meta?.form;

  const setStatus = useMutation({
    mutationFn: ({ rid, status }: { rid: string; status: string }) => formService.updateResponse(id, rid, { status: status as any }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['form-responses', id] }); },
    onError: (e: any) => toast({ title: 'Error', description: e?.response?.data?.message || 'Failed', variant: 'destructive' }),
  });

  const saveDetail = useMutation({
    mutationFn: (payload: Partial<FormResponse>) => formService.updateResponse(id, detail!._id, payload),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['form-responses', id] }); toast({ title: 'Saved' }); setDetail(null); },
    onError: (e: any) => toast({ title: 'Error', description: e?.response?.data?.message || 'Failed', variant: 'destructive' }),
  });

  const convert = useMutation({
    mutationFn: (rid: string) => formService.convertResponse(id, rid),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['form-responses', id] }); toast({ title: 'Converted to admission enquiry' }); setDetail(null); },
    onError: (e: any) => toast({ title: 'Error', description: e?.response?.data?.message || 'Failed to convert', variant: 'destructive' }),
  });

  const del = useMutation({
    mutationFn: (rid: string) => formService.removeResponse(id, rid),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['form-responses', id] }); toast({ title: 'Deleted' }); },
  });

  const selection = useRowSelection<any>((x: any) => x._id);
  const handleBulkDelete = async () => {
    for (const id of selection.selectedKeys) { await del.mutateAsync(id); }
    selection.clear();
  };

  return (
    <AppLayout>
      <div className="font-inter space-y-6">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" onClick={() => navigate('/forms')}><ArrowLeft className="h-4 w-4" /></Button>
          <PageHeader
            title={formMeta?.title || 'Responses'}
            subtitle="Triage submissions through the lead pipeline and convert them into admissions."
            icon={Inbox}
            className="flex-1"
          />
        </div>

        <div className="flex flex-wrap gap-2">
          <Badge variant="outline" className={`cursor-pointer ${statusFilter === '' ? 'ring-1 ring-primary' : ''}`} onClick={() => setStatusFilter('')}>
            All {rows.length ? '' : ''}
          </Badge>
          {LEAD_STATUSES.map((s) => (
            <Badge key={s} variant="outline" className={`cursor-pointer capitalize ${statusColors[s]} ${statusFilter === s ? 'ring-1 ring-primary' : ''}`} onClick={() => setStatusFilter(s)}>
              {s} {counts[s] ? `(${counts[s]})` : ''}
            </Badge>
          ))}
        </div>

        <Input placeholder="Search by name, email, phone…" value={search} onChange={(e) => setSearch(e.target.value)} className="max-w-sm" />

        <Card>
          <CardContent className="p-0">
            {isLoading ? (
              <div className="flex justify-center py-10"><Loader2 className="h-6 w-6 animate-spin" /></div>
            ) : rows.length === 0 ? (
              <div className="text-center py-10 text-muted-foreground text-sm">No responses yet.</div>
            ) : (
              <><BulkActionBar count={selection.count} onClear={selection.clear}><Button size="sm" variant="destructive" className="h-7 gap-1" onClick={handleBulkDelete}><Trash2 className="h-3.5 w-3.5" /> Delete</Button></BulkActionBar>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-10"><Checkbox checked={selection.allSelected(rows)} onCheckedChange={() => selection.toggleAll(rows)} aria-label="Select all" /></TableHead><TableHead>Submitted</TableHead>
                    <TableHead>Name</TableHead>
                    <TableHead>Email</TableHead>
                    <TableHead>Phone</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((r) => (
                    <TableRow key={r._id}><TableCell className="w-10" onClick={e => e.stopPropagation()}><Checkbox checked={selection.isSelected(r)} onCheckedChange={() => selection.toggle(r)} aria-label="Select row" /></TableCell>
                      <TableCell className="text-sm whitespace-nowrap">{r.submittedAt ? new Date(r.submittedAt).toLocaleDateString() : '—'}</TableCell>
                      <TableCell className="font-medium">{r.name || '—'}</TableCell>
                      <TableCell className="text-sm">{r.email || '—'}</TableCell>
                      <TableCell className="text-sm">{r.phone || '—'}</TableCell>
                      <TableCell>
                        <Select value={r.status} onValueChange={(v) => setStatus.mutate({ rid: r._id, status: v })}>
                          <SelectTrigger className={`h-7 w-32 text-xs capitalize ${statusColors[r.status]}`}><SelectValue /></SelectTrigger>
                          <SelectContent>{LEAD_STATUSES.map((s) => <SelectItem key={s} value={s} className="capitalize">{s}</SelectItem>)}</SelectContent>
                        </Select>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-1">
                          <Button size="icon" variant="ghost" title="View details" aria-label="View details" onClick={() => setDetail(r)}><Eye className="h-4 w-4" /></Button>
                          {!r.convertedAdmissionId && (
                            <Button size="icon" variant="ghost" title="Convert to admission" aria-label="Convert to admission" onClick={() => confirm({ title: 'Convert to admission', description: 'Create an admission enquiry from this response?', confirmText: 'Convert' }, () => convert.mutate(r._id))}><GraduationCap className="h-4 w-4 text-green-600" /></Button>
                          )}
                          <Button size="icon" variant="ghost" title="Delete" aria-label="Delete response" onClick={() => confirm({ title: 'Delete response', description: 'Delete this response? This cannot be undone.', confirmText: 'Delete', variant: 'destructive' }, () => del.mutate(r._id))}><Trash2 className="h-4 w-4 text-red-500" /></Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table></>
            )}
          </CardContent>
        </Card>
      </div>

      <Dialog open={!!detail} onOpenChange={(o) => !o && setDetail(null)}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle>Response details</DialogTitle></DialogHeader>
          {detail && (
            <div className="space-y-3">
              <div className="rounded-md border divide-y text-sm">
                {Object.entries(detail.data || {}).map(([k, v]) => (
                  <div key={k} className="flex gap-3 p-2">
                    <div className="w-40 shrink-0 text-muted-foreground">{k}</div>
                    <div className="flex-1 break-words">{Array.isArray(v) ? v.join(', ') : String(v)}</div>
                  </div>
                ))}
                {Object.keys(detail.data || {}).length === 0 && <div className="p-2 text-muted-foreground">No data.</div>}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>Status</Label>
                  <Select value={detail.status} onValueChange={(v) => setDetail({ ...detail, status: v as any })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>{LEAD_STATUSES.map((s) => <SelectItem key={s} value={s} className="capitalize">{s}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                <div>
                  <Label>Assigned to</Label>
                  <Input value={detail.assignedTo || ''} onChange={(e) => setDetail({ ...detail, assignedTo: e.target.value })} placeholder="Staff name" />
                </div>
              </div>
              <div>
                <Label>Notes</Label>
                <Textarea rows={3} value={detail.notes || ''} onChange={(e) => setDetail({ ...detail, notes: e.target.value })} placeholder="Follow-up notes…" />
              </div>
              {detail.convertedAdmissionId && (
                <StatusChip status="converted" label="Already converted to an admission" />
              )}
            </div>
          )}
          <DialogFooter className="gap-2">
            {detail && !detail.convertedAdmissionId && (
              <Button variant="outline" onClick={() => convert.mutate(detail._id)} disabled={convert.isPending}>
                <GraduationCap className="h-4 w-4 mr-1" /> Convert to admission
              </Button>
            )}
            <Button onClick={() => saveDetail.mutate({ status: detail!.status, assignedTo: detail!.assignedTo, notes: detail!.notes })} disabled={saveDetail.isPending}>
              {saveDetail.isPending && <Loader2 className="h-4 w-4 mr-1 animate-spin" />} Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <ConfirmationComponent />
    </AppLayout>
  );
}
