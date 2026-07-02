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
import { Loader2, Plus, Trash2, Pencil, ShieldAlert, CheckCircle2 } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { useToast } from '@/hooks/use-toast';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { disciplineService, DisciplineRecord } from '@/services/operationsService';
import { useBranchContext } from '@/contexts/BranchContext';
import StudentPicker from '@/components/operations/StudentPicker';

const TYPES = ['incident', 'warning', 'suspension', 'detention', 'merit', 'award'];
const typeColors: Record<string, string> = {
  incident: 'bg-orange-50 text-orange-700',
  warning: 'bg-amber-50 text-amber-700',
  suspension: 'bg-red-50 text-red-700',
  detention: 'bg-purple-50 text-purple-700',
  merit: 'bg-green-50 text-green-700',
  award: 'bg-emerald-50 text-emerald-700',
};

const emptyForm: Partial<DisciplineRecord> = { type: 'incident', severity: 'low', title: '', description: '', actionTaken: '', points: 0, status: 'open', notes: '' };

export default function Discipline() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { selectedBranchId } = useBranchContext();
  const [open, setOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [student, setStudent] = useState({ id: '', name: '' });
  const [form, setForm] = useState<Partial<DisciplineRecord>>(emptyForm);
  const [typeFilter, setTypeFilter] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['discipline', typeFilter, selectedBranchId],
    queryFn: () => disciplineService.getAll({ type: typeFilter || undefined }),
  });
  const rows: DisciplineRecord[] = data?.data || [];

  const upsert = useMutation({
    mutationFn: (p: any) => (editId ? disciplineService.update(editId, p) : disciplineService.create(p)),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['discipline'] }); toast({ title: editId ? 'Record updated' : 'Record added' }); setOpen(false); },
    onError: (e: any) => toast({ title: 'Error', description: e?.response?.data?.message || 'Failed', variant: 'destructive' }),
  });
  const del = useMutation({ mutationFn: (id: string) => disciplineService.remove(id), onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['discipline'] }); toast({ title: 'Deleted' }); } });
  const resolve = useMutation({
    mutationFn: (id: string) => disciplineService.update(id, { status: 'resolved' }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['discipline'] }); toast({ title: 'Resolved' }); },
  });

  const openCreate = () => { setEditId(null); setStudent({ id: '', name: '' }); setForm(emptyForm); setOpen(true); };
  const openEdit = (r: DisciplineRecord) => {
    setEditId(r._id); setStudent({ id: r.studentId, name: r.studentName });
    setForm({ ...r, date: r.date ? r.date.slice(0, 10) : '' });
    setOpen(true);
  };
  const submit = () => {
    if (!editId && !student.id) { toast({ title: 'Select a student', variant: 'destructive' }); return; }
    if (!form.title?.trim()) { toast({ title: 'Title is required', variant: 'destructive' }); return; }
    const payload: any = { ...form };
    if (!editId) payload.studentId = student.id;
    if (!payload.date) delete payload.date;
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
        <PageHeader title="Discipline & Conduct" subtitle="Track incidents, warnings, merits and awards." icon={ShieldAlert}>
          <Button onClick={openCreate}><Plus className="h-4 w-4 mr-1" /> New Record</Button>
        </PageHeader>

        <div className="flex flex-wrap gap-2">
          <Badge variant="outline" className="cursor-pointer" onClick={() => setTypeFilter('')}>All</Badge>
          {TYPES.map((t) => (
            <Badge key={t} variant="outline" className={`cursor-pointer ${typeFilter === t ? 'ring-1 ring-primary' : ''}`} onClick={() => setTypeFilter(t)}>{t}</Badge>
          ))}
        </div>

        <Card>
          <CardContent className="p-0">
            {isLoading ? <div className="flex justify-center py-10"><Loader2 className="h-6 w-6 animate-spin" /></div>
              : rows.length === 0 ? <div className="text-center py-10 text-muted-foreground text-sm">No records yet.</div>
              : (
                <><BulkActionBar count={selection.count} onClear={selection.clear}><Button size="sm" variant="destructive" className="h-7 gap-1" onClick={handleBulkDelete}><Trash2 className="h-3.5 w-3.5" /> Delete</Button></BulkActionBar>
              <Table>
                  <TableHeader><TableRow><TableHead className="w-10"><Checkbox checked={selection.allSelected(rows)} onCheckedChange={() => selection.toggleAll(rows)} aria-label="Select all" /></TableHead><TableHead>Date</TableHead><TableHead>Student</TableHead><TableHead>Type</TableHead><TableHead>Title</TableHead><TableHead>Points</TableHead><TableHead>Status</TableHead><TableHead className="text-right">Actions</TableHead></TableRow></TableHeader>
                  <TableBody>
                    {rows.map((r) => (
                      <TableRow key={r._id}><TableCell className="w-10" onClick={e => e.stopPropagation()}><Checkbox checked={selection.isSelected(r)} onCheckedChange={() => selection.toggle(r)} aria-label="Select row" /></TableCell>
                        <TableCell className="text-sm">{r.date ? new Date(r.date).toLocaleDateString() : '—'}</TableCell>
                        <TableCell className="font-medium">{r.studentName}{r.className ? <span className="text-xs text-muted-foreground"> · {r.className}</span> : null}</TableCell>
                        <TableCell><Badge className={typeColors[r.type]}>{r.type}</Badge></TableCell>
                        <TableCell className="text-sm max-w-[220px] truncate">{r.title}</TableCell>
                        <TableCell className={r.points < 0 ? 'text-destructive' : r.points > 0 ? 'text-green-600' : ''}>{r.points}</TableCell>
                        <TableCell><Badge variant={r.status === 'resolved' ? 'secondary' : 'outline'}>{r.status}</Badge></TableCell>
                        <TableCell className="text-right space-x-1">
                          {r.status === 'open' && <Button size="icon" variant="ghost" title="Resolve" onClick={() => resolve.mutate(r._id)}><CheckCircle2 className="h-4 w-4 text-green-600" /></Button>}
                          <Button size="icon" variant="ghost" onClick={() => openEdit(r)}><Pencil className="h-4 w-4" /></Button>
                          <Button size="icon" variant="ghost" onClick={() => del.mutate(r._id)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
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
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle className="flex items-center gap-2"><ShieldAlert className="h-5 w-5" /> {editId ? 'Edit Record' : 'New Record'}</DialogTitle></DialogHeader>
          <div className="space-y-3">
            {!editId && <StudentPicker value={student.id} onChange={(id, name) => setStudent({ id, name })} />}
            {editId && <div className="text-sm font-medium">{student.name}</div>}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Type</Label>
                <Select value={form.type} onValueChange={(v) => setForm({ ...form, type: v as any })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>{TYPES.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>Severity</Label>
                <Select value={form.severity} onValueChange={(v) => setForm({ ...form, severity: v as any })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent><SelectItem value="low">Low</SelectItem><SelectItem value="medium">Medium</SelectItem><SelectItem value="high">High</SelectItem></SelectContent>
                </Select>
              </div>
              <div className="space-y-1"><Label>Date</Label><Input type="date" value={(form as any).date || ''} onChange={(e) => setForm({ ...form, date: e.target.value })} /></div>
              <div className="space-y-1"><Label>Points (+/-)</Label><Input type="number" value={form.points ?? 0} onChange={(e) => setForm({ ...form, points: Number(e.target.value) })} /></div>
            </div>
            <div className="space-y-1"><Label>Title *</Label><Input value={form.title || ''} onChange={(e) => setForm({ ...form, title: e.target.value })} /></div>
            <div className="space-y-1"><Label>Description</Label><Textarea rows={2} value={form.description || ''} onChange={(e) => setForm({ ...form, description: e.target.value })} /></div>
            <div className="space-y-1"><Label>Action Taken</Label><Textarea rows={2} value={form.actionTaken || ''} onChange={(e) => setForm({ ...form, actionTaken: e.target.value })} /></div>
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
