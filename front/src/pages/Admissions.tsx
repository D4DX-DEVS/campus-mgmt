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
import { Loader2, Plus, Trash2, Pencil, UserPlus, GraduationCap } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { useToast } from '@/hooks/use-toast';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { admissionsService, Admission } from '@/services/operationsService';
import { useBranchContext } from '@/contexts/BranchContext';

const STATUSES = ['enquiry', 'application', 'interview', 'offered', 'admitted', 'rejected', 'withdrawn'];
const SOURCES = ['walk_in', 'website', 'referral', 'phone', 'social', 'other'];
const statusColors: Record<string, string> = {
  enquiry: 'bg-blue-50 text-blue-700',
  application: 'bg-indigo-50 text-indigo-700',
  interview: 'bg-purple-50 text-purple-700',
  offered: 'bg-amber-50 text-amber-700',
  admitted: 'bg-green-50 text-green-700',
  rejected: 'bg-red-50 text-red-700',
  withdrawn: 'bg-gray-100 text-gray-600',
};

const emptyForm: Partial<Admission> = {
  applicantName: '', gender: 'male', classApplyingFor: '', academicYear: '', parentName: '',
  parentMobile: '', parentEmail: '', address: '', previousSchool: '', source: 'walk_in',
  status: 'enquiry', followUpDate: '', notes: '',
};

export default function Admissions() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { selectedBranchId } = useBranchContext();
  const [open, setOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [form, setForm] = useState<Partial<Admission>>(emptyForm);
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['admissions', statusFilter, search, selectedBranchId],
    queryFn: () => admissionsService.getAll({ status: statusFilter || undefined, search: search || undefined, limit: 100 }),
  });
  const rows: Admission[] = data?.data || [];
  const counts: Record<string, number> = data?.meta?.counts || {};

  const upsert = useMutation({
    mutationFn: (payload: Partial<Admission>) =>
      editId ? admissionsService.update(editId, payload) : admissionsService.create(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admissions'] });
      toast({ title: editId ? 'Enquiry updated' : 'Enquiry added' });
      setOpen(false);
    },
    onError: (e: any) => toast({ title: 'Error', description: e?.response?.data?.message || 'Failed to save', variant: 'destructive' }),
  });

  const del = useMutation({
    mutationFn: (id: string) => admissionsService.remove(id),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['admissions'] }); toast({ title: 'Deleted' }); },
  });

  const convert = useMutation({
    mutationFn: (id: string) => admissionsService.convert(id),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['admissions'] }); toast({ title: 'Marked as admitted' }); },
    onError: (e: any) => toast({ title: 'Error', description: e?.response?.data?.message || 'Failed', variant: 'destructive' }),
  });

  const openCreate = () => { setEditId(null); setForm(emptyForm); setOpen(true); };
  const openEdit = (a: Admission) => {
    setEditId(a._id);
    setForm({ ...a, followUpDate: a.followUpDate ? a.followUpDate.slice(0, 10) : '', dateOfBirth: a.dateOfBirth ? a.dateOfBirth.slice(0, 10) : '' });
    setOpen(true);
  };
  const submit = () => {
    if (!form.applicantName?.trim()) { toast({ title: 'Applicant name is required', variant: 'destructive' }); return; }
    const payload: any = { ...form };
    if (!payload.followUpDate) delete payload.followUpDate;
    if (!payload.dateOfBirth) delete payload.dateOfBirth;
    upsert.mutate(payload);
  };

  const selection = useRowSelection<any>((x: any) => x._id);
  const handleBulkDelete = async () => {
    for (const id of selection.selectedKeys) { await del.mutateAsync(id); }
    selection.clear();
  };

  return (
    <AppLayout>
      <div className="font-inter space-y-6">
        <PageHeader title="Admissions & Enquiries" subtitle="Track prospective students through the admission pipeline." icon={UserPlus}>
          <Button onClick={openCreate}><Plus className="h-4 w-4 mr-1" /> New Enquiry</Button>
        </PageHeader>

        <div className="flex flex-wrap gap-2">
          <Badge variant="outline" className="cursor-pointer" onClick={() => setStatusFilter('')}>All</Badge>
          {STATUSES.map((s) => (
            <Badge key={s} variant="outline" className={`cursor-pointer ${statusFilter === s ? 'ring-1 ring-primary' : ''}`} onClick={() => setStatusFilter(s)}>
              {s} {counts[s] ? `(${counts[s]})` : ''}
            </Badge>
          ))}
        </div>

        <Input placeholder="Search by name, application no, parent…" value={search} onChange={(e) => setSearch(e.target.value)} className="max-w-sm" />

        <Card>
          <CardContent className="p-0">
            {isLoading ? (
              <div className="flex justify-center py-10"><Loader2 className="h-6 w-6 animate-spin" /></div>
            ) : rows.length === 0 ? (
              <div className="text-center py-10 text-muted-foreground text-sm">No enquiries yet.</div>
            ) : (
              <><BulkActionBar count={selection.count} onClear={selection.clear}><Button size="sm" variant="destructive" className="h-7 gap-1" onClick={handleBulkDelete}><Trash2 className="h-3.5 w-3.5" /> Delete</Button></BulkActionBar>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-10"><Checkbox checked={selection.allSelected(rows)} onCheckedChange={() => selection.toggleAll(rows)} aria-label="Select all" /></TableHead><TableHead>App No</TableHead>
                    <TableHead>Applicant</TableHead>
                    <TableHead>Class</TableHead>
                    <TableHead>Parent</TableHead>
                    <TableHead>Source</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((a) => (
                    <TableRow key={a._id}><TableCell className="w-10" onClick={e => e.stopPropagation()}><Checkbox checked={selection.isSelected(a)} onCheckedChange={() => selection.toggle(a)} aria-label="Select row" /></TableCell>
                      <TableCell className="font-mono text-xs">{a.applicationNo || '—'}</TableCell>
                      <TableCell className="font-medium">{a.applicantName}</TableCell>
                      <TableCell>{a.classApplyingFor || '—'}</TableCell>
                      <TableCell className="text-sm">{a.parentName || '—'}<br /><span className="text-xs text-muted-foreground">{a.parentMobile}</span></TableCell>
                      <TableCell className="text-xs">{a.source}</TableCell>
                      <TableCell><Badge className={statusColors[a.status]}>{a.status}</Badge></TableCell>
                      <TableCell className="text-right space-x-1">
                        {a.status !== 'admitted' && (
                          <Button size="icon" variant="ghost" title="Mark admitted" onClick={() => convert.mutate(a._id)}><GraduationCap className="h-4 w-4" /></Button>
                        )}
                        <Button size="icon" variant="ghost" onClick={() => openEdit(a)}><Pencil className="h-4 w-4" /></Button>
                        <Button size="icon" variant="ghost" onClick={() => del.mutate(a._id)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table></>
            )}
          </CardContent>
        </Card>
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><UserPlus className="h-5 w-5" /> {editId ? 'Edit Enquiry' : 'New Enquiry'}</DialogTitle>
          </DialogHeader>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1"><Label>Applicant Name *</Label><Input value={form.applicantName || ''} onChange={(e) => setForm({ ...form, applicantName: e.target.value })} /></div>
            <div className="space-y-1">
              <Label>Gender</Label>
              <Select value={form.gender} onValueChange={(v) => setForm({ ...form, gender: v as any })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="male">Male</SelectItem><SelectItem value="female">Female</SelectItem><SelectItem value="other">Other</SelectItem></SelectContent>
              </Select>
            </div>
            <div className="space-y-1"><Label>Date of Birth</Label><Input type="date" value={(form as any).dateOfBirth || ''} onChange={(e) => setForm({ ...form, dateOfBirth: e.target.value })} /></div>
            <div className="space-y-1"><Label>Class Applying For</Label><Input value={form.classApplyingFor || ''} onChange={(e) => setForm({ ...form, classApplyingFor: e.target.value })} /></div>
            <div className="space-y-1"><Label>Academic Year</Label><Input value={form.academicYear || ''} onChange={(e) => setForm({ ...form, academicYear: e.target.value })} placeholder="2025-26" /></div>
            <div className="space-y-1"><Label>Parent / Guardian</Label><Input value={form.parentName || ''} onChange={(e) => setForm({ ...form, parentName: e.target.value })} /></div>
            <div className="space-y-1"><Label>Parent Mobile</Label><Input value={form.parentMobile || ''} onChange={(e) => setForm({ ...form, parentMobile: e.target.value })} /></div>
            <div className="space-y-1"><Label>Parent Email</Label><Input value={form.parentEmail || ''} onChange={(e) => setForm({ ...form, parentEmail: e.target.value })} /></div>
            <div className="space-y-1">
              <Label>Source</Label>
              <Select value={form.source} onValueChange={(v) => setForm({ ...form, source: v as any })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{SOURCES.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label>Status</Label>
              <Select value={form.status} onValueChange={(v) => setForm({ ...form, status: v as any })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{STATUSES.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1"><Label>Follow-up Date</Label><Input type="date" value={form.followUpDate || ''} onChange={(e) => setForm({ ...form, followUpDate: e.target.value })} /></div>
            <div className="space-y-1"><Label>Previous School</Label><Input value={form.previousSchool || ''} onChange={(e) => setForm({ ...form, previousSchool: e.target.value })} /></div>
            <div className="space-y-1 sm:col-span-2"><Label>Address</Label><Textarea rows={2} value={form.address || ''} onChange={(e) => setForm({ ...form, address: e.target.value })} /></div>
            <div className="space-y-1 sm:col-span-2"><Label>Notes</Label><Textarea rows={2} value={form.notes || ''} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={submit} disabled={upsert.isPending}>{upsert.isPending && <Loader2 className="h-4 w-4 mr-1 animate-spin" />}Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AppLayout>
  );
}
