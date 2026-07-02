import { useState } from 'react';
import { AppLayout } from '@/components/layout/AppLayout';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Checkbox } from '@/components/ui/checkbox';
import { BulkActionBar } from '@/components/ui/bulk-action-bar';
import { useRowSelection } from '@/hooks/useRowSelection';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Loader2, Plus, Trash2, Pencil, HeartPulse, Stethoscope } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { useToast } from '@/hooks/use-toast';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { healthService, HealthRecord, HealthIncident } from '@/services/operationsService';
import { useBranchContext } from '@/contexts/BranchContext';
import StudentPicker from '@/components/operations/StudentPicker';

const INCIDENT_TYPES = ['illness', 'injury', 'checkup', 'vaccination', 'other'];

export default function HealthRecords() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { selectedBranchId } = useBranchContext();

  // Records
  const [recOpen, setRecOpen] = useState(false);
  const [recEditId, setRecEditId] = useState<string | null>(null);
  const [recStudent, setRecStudent] = useState({ id: '', name: '' });
  const [rec, setRec] = useState<Partial<HealthRecord>>({});

  // Incidents
  const [incOpen, setIncOpen] = useState(false);
  const [incStudent, setIncStudent] = useState({ id: '', name: '' });
  const [inc, setInc] = useState<Partial<HealthIncident>>({ type: 'illness', description: '' });

  const recordsQ = useQuery({ queryKey: ['health-records', selectedBranchId], queryFn: () => healthService.getRecords() });
  const incidentsQ = useQuery({ queryKey: ['health-incidents', selectedBranchId], queryFn: () => healthService.getIncidents() });
  const records: HealthRecord[] = recordsQ.data?.data || [];
  const incidents: HealthIncident[] = incidentsQ.data?.data || [];

  const recSave = useMutation({
    mutationFn: (p: any) => (recEditId ? healthService.updateRecord(recEditId, p) : healthService.saveRecord(p)),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['health-records'] }); toast({ title: 'Saved' }); setRecOpen(false); },
    onError: (e: any) => toast({ title: 'Error', description: e?.response?.data?.message || 'Failed', variant: 'destructive' }),
  });
  const recDel = useMutation({ mutationFn: (id: string) => healthService.removeRecord(id), onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['health-records'] }); toast({ title: 'Deleted' }); } });
  const incSave = useMutation({
    mutationFn: (p: any) => healthService.createIncident(p),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['health-incidents'] }); toast({ title: 'Recorded' }); setIncOpen(false); },
    onError: (e: any) => toast({ title: 'Error', description: e?.response?.data?.message || 'Failed', variant: 'destructive' }),
  });
  const incDel = useMutation({ mutationFn: (id: string) => healthService.removeIncident(id), onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['health-incidents'] }); toast({ title: 'Deleted' }); } });

  const openRecCreate = () => { setRecEditId(null); setRecStudent({ id: '', name: '' }); setRec({}); setRecOpen(true); };
  const openRecEdit = (r: HealthRecord) => {
    setRecEditId(r._id); setRecStudent({ id: r.studentId, name: r.studentName });
    setRec({ ...r, lastCheckupDate: r.lastCheckupDate ? r.lastCheckupDate.slice(0, 10) : '' });
    setRecOpen(true);
  };
  const submitRec = () => {
    if (!recEditId && !recStudent.id) { toast({ title: 'Select a student', variant: 'destructive' }); return; }
    const payload: any = { ...rec };
    if (!recEditId) payload.studentId = recStudent.id;
    if (!payload.lastCheckupDate) delete payload.lastCheckupDate;
    if (payload.height === '' || payload.height == null) delete payload.height;
    if (payload.weight === '' || payload.weight == null) delete payload.weight;
    recSave.mutate(payload);
  };
  const openIncCreate = () => { setIncStudent({ id: '', name: '' }); setInc({ type: 'illness', description: '' }); setIncOpen(true); };
  const submitInc = () => {
    if (!incStudent.id) { toast({ title: 'Select a student', variant: 'destructive' }); return; }
    if (!inc.description?.trim()) { toast({ title: 'Description is required', variant: 'destructive' }); return; }
    incSave.mutate({ ...inc, studentId: incStudent.id });
  };

  const selection = useRowSelection<any>((x: any) => x._id);
  const handleBulkDelete = async () => {
    for (const id of selection.selectedKeys) { await recDel.mutateAsync(id); }
    selection.clear();
  };

  return (
    <AppLayout>
      <div className="font-inter space-y-6">
        <PageHeader title="Health Records" subtitle="Student medical profiles and clinic visit log." icon={HeartPulse} />

        <Tabs defaultValue="records">
          <TabsList>
            <TabsTrigger value="records">Medical Profiles</TabsTrigger>
            <TabsTrigger value="incidents">Clinic Log</TabsTrigger>
          </TabsList>

          <TabsContent value="records" className="space-y-3">
            <div className="flex justify-end"><Button onClick={openRecCreate}><Plus className="h-4 w-4 mr-1" /> New Profile</Button></div>
            <Card><CardContent className="p-0">
              {recordsQ.isLoading ? <div className="flex justify-center py-10"><Loader2 className="h-6 w-6 animate-spin" /></div>
                : records.length === 0 ? <div className="text-center py-10 text-muted-foreground text-sm">No medical profiles yet.</div>
                : (
                  <><BulkActionBar count={selection.count} onClear={selection.clear}><Button size="sm" variant="destructive" className="h-7 gap-1" onClick={handleBulkDelete}><Trash2 className="h-3.5 w-3.5" /> Delete</Button></BulkActionBar>
              <Table>
                    <TableHeader><TableRow><TableHead className="w-10"><Checkbox checked={selection.allSelected(records)} onCheckedChange={() => selection.toggleAll(records)} aria-label="Select all" /></TableHead><TableHead>Student</TableHead><TableHead>Blood</TableHead><TableHead>Allergies</TableHead><TableHead>Conditions</TableHead><TableHead>Emergency</TableHead><TableHead className="text-right">Actions</TableHead></TableRow></TableHeader>
                    <TableBody>
                      {records.map((r) => (
                        <TableRow key={r._id}><TableCell className="w-10" onClick={e => e.stopPropagation()}><Checkbox checked={selection.isSelected(r)} onCheckedChange={() => selection.toggle(r)} aria-label="Select row" /></TableCell>
                          <TableCell className="font-medium">{r.studentName}{r.className ? <span className="text-xs text-muted-foreground"> · {r.className}</span> : null}</TableCell>
                          <TableCell>{r.bloodGroup || '—'}</TableCell>
                          <TableCell className="text-sm max-w-[180px] truncate">{r.allergies || '—'}</TableCell>
                          <TableCell className="text-sm max-w-[180px] truncate">{r.medicalConditions || '—'}</TableCell>
                          <TableCell className="text-sm">{r.emergencyPhone || '—'}</TableCell>
                          <TableCell className="text-right space-x-1">
                            <Button size="icon" variant="ghost" onClick={() => openRecEdit(r)}><Pencil className="h-4 w-4" /></Button>
                            <Button size="icon" variant="ghost" onClick={() => recDel.mutate(r._id)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table></>
                )}
            </CardContent></Card>
          </TabsContent>

          <TabsContent value="incidents" className="space-y-3">
            <div className="flex justify-end"><Button onClick={openIncCreate}><Plus className="h-4 w-4 mr-1" /> Record Visit</Button></div>
            <Card><CardContent className="p-0">
              {incidentsQ.isLoading ? <div className="flex justify-center py-10"><Loader2 className="h-6 w-6 animate-spin" /></div>
                : incidents.length === 0 ? <div className="text-center py-10 text-muted-foreground text-sm">No clinic visits logged.</div>
                : (
                  <Table>
                    <TableHeader><TableRow><TableHead>Date</TableHead><TableHead>Student</TableHead><TableHead>Type</TableHead><TableHead>Description</TableHead><TableHead className="text-right">Actions</TableHead></TableRow></TableHeader>
                    <TableBody>
                      {incidents.map((i) => (
                        <TableRow key={i._id}>
                          <TableCell className="text-sm">{i.date ? new Date(i.date).toLocaleDateString() : '—'}</TableCell>
                          <TableCell className="font-medium">{i.studentName}</TableCell>
                          <TableCell><Badge variant="outline">{i.type}</Badge></TableCell>
                          <TableCell className="text-sm max-w-[280px] truncate">{i.description}</TableCell>
                          <TableCell className="text-right"><Button size="icon" variant="ghost" onClick={() => incDel.mutate(i._id)}><Trash2 className="h-4 w-4 text-destructive" /></Button></TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
            </CardContent></Card>
          </TabsContent>
        </Tabs>
      </div>

      {/* Record dialog */}
      <Dialog open={recOpen} onOpenChange={setRecOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle className="flex items-center gap-2"><HeartPulse className="h-5 w-5" /> {recEditId ? 'Edit Medical Profile' : 'New Medical Profile'}</DialogTitle></DialogHeader>
          <div className="space-y-3">
            {!recEditId && <StudentPicker value={recStudent.id} onChange={(id, name) => setRecStudent({ id, name })} />}
            {recEditId && <div className="text-sm font-medium">{recStudent.name}</div>}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <div className="space-y-1"><Label>Blood Group</Label><Input value={rec.bloodGroup || ''} onChange={(e) => setRec({ ...rec, bloodGroup: e.target.value })} /></div>
              <div className="space-y-1"><Label>Height (cm)</Label><Input type="number" value={(rec.height as any) ?? ''} onChange={(e) => setRec({ ...rec, height: e.target.value === '' ? undefined : Number(e.target.value) })} /></div>
              <div className="space-y-1"><Label>Weight (kg)</Label><Input type="number" value={(rec.weight as any) ?? ''} onChange={(e) => setRec({ ...rec, weight: e.target.value === '' ? undefined : Number(e.target.value) })} /></div>
              <div className="space-y-1"><Label>Emergency Contact</Label><Input value={rec.emergencyContact || ''} onChange={(e) => setRec({ ...rec, emergencyContact: e.target.value })} /></div>
              <div className="space-y-1"><Label>Emergency Phone</Label><Input value={rec.emergencyPhone || ''} onChange={(e) => setRec({ ...rec, emergencyPhone: e.target.value })} /></div>
              <div className="space-y-1"><Label>Last Checkup</Label><Input type="date" value={rec.lastCheckupDate || ''} onChange={(e) => setRec({ ...rec, lastCheckupDate: e.target.value })} /></div>
              <div className="space-y-1"><Label>Doctor Name</Label><Input value={rec.doctorName || ''} onChange={(e) => setRec({ ...rec, doctorName: e.target.value })} /></div>
              <div className="space-y-1"><Label>Doctor Phone</Label><Input value={rec.doctorPhone || ''} onChange={(e) => setRec({ ...rec, doctorPhone: e.target.value })} /></div>
            </div>
            <div className="space-y-1"><Label>Allergies</Label><Textarea rows={2} value={rec.allergies || ''} onChange={(e) => setRec({ ...rec, allergies: e.target.value })} /></div>
            <div className="space-y-1"><Label>Medical Conditions</Label><Textarea rows={2} value={rec.medicalConditions || ''} onChange={(e) => setRec({ ...rec, medicalConditions: e.target.value })} /></div>
            <div className="space-y-1"><Label>Medications</Label><Textarea rows={2} value={rec.medications || ''} onChange={(e) => setRec({ ...rec, medications: e.target.value })} /></div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRecOpen(false)}>Cancel</Button>
            <Button onClick={submitRec} disabled={recSave.isPending}>{recSave.isPending && <Loader2 className="h-4 w-4 mr-1 animate-spin" />}Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Incident dialog */}
      <Dialog open={incOpen} onOpenChange={setIncOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle className="flex items-center gap-2"><Stethoscope className="h-5 w-5" /> Record Clinic Visit</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <StudentPicker value={incStudent.id} onChange={(id, name) => setIncStudent({ id, name })} />
            <div className="space-y-1">
              <Label>Type</Label>
              <Select value={inc.type} onValueChange={(v) => setInc({ ...inc, type: v as any })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{INCIDENT_TYPES.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1"><Label>Description *</Label><Textarea rows={2} value={inc.description || ''} onChange={(e) => setInc({ ...inc, description: e.target.value })} /></div>
            <div className="space-y-1"><Label>Treatment</Label><Textarea rows={2} value={inc.treatment || ''} onChange={(e) => setInc({ ...inc, treatment: e.target.value })} /></div>
            <div className="space-y-1"><Label>Action Taken</Label><Input value={inc.actionTaken || ''} onChange={(e) => setInc({ ...inc, actionTaken: e.target.value })} /></div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIncOpen(false)}>Cancel</Button>
            <Button onClick={submitInc} disabled={incSave.isPending}>{incSave.isPending && <Loader2 className="h-4 w-4 mr-1 animate-spin" />}Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AppLayout>
  );
}
