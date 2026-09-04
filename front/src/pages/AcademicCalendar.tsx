import { useState } from 'react';
import { AppLayout } from '@/components/layout/AppLayout';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { BulkActionBar } from '@/components/ui/bulk-action-bar';
import { useRowSelection } from '@/hooks/useRowSelection';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Loader2, Plus, Trash2, Pencil, CalendarDays, List } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { AcademicCalendarMonthView } from '@/components/calendar/AcademicCalendarMonthView';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useToast } from '@/hooks/use-toast';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { calendarService, CalendarEvent } from '@/services/operationsService';
import { useBranchContext } from '@/contexts/BranchContext';

const TYPES = ['holiday', 'event', 'exam', 'meeting', 'activity', 'other'];
const AUDIENCES = ['all', 'staff', 'students', 'parents'];
const typeColors: Record<string, string> = {
  holiday: 'bg-red-50 text-red-700',
  event: 'bg-blue-50 text-blue-700',
  exam: 'bg-purple-50 text-purple-700',
  meeting: 'bg-amber-50 text-amber-700',
  activity: 'bg-green-50 text-green-700',
  other: 'bg-gray-100 text-gray-600',
};

const emptyForm: Partial<CalendarEvent> = {
  title: '', description: '', type: 'event', startDate: '', endDate: '', allDay: true,
  audience: 'all', location: '', isHoliday: false,
};

export default function AcademicCalendar() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { selectedBranchId } = useBranchContext();
  const [open, setOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [form, setForm] = useState<Partial<CalendarEvent>>(emptyForm);
  const [typeFilter, setTypeFilter] = useState('');
  const [viewMode, setViewMode] = useState<'calendar' | 'list'>('calendar');

  const { data, isLoading } = useQuery({
    queryKey: ['calendar', typeFilter, selectedBranchId],
    queryFn: () => calendarService.getAll({ type: typeFilter || undefined }),
  });
  const rows: CalendarEvent[] = data?.data || [];

  const upsert = useMutation({
    mutationFn: (payload: Partial<CalendarEvent>) =>
      editId ? calendarService.update(editId, payload) : calendarService.create(payload),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['calendar'] }); toast({ title: editId ? 'Event updated' : 'Event added' }); setOpen(false); },
    onError: (e: any) => toast({ title: 'Error', description: e?.response?.data?.message || 'Failed', variant: 'destructive' }),
  });
  const del = useMutation({
    mutationFn: (id: string) => calendarService.remove(id),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['calendar'] }); toast({ title: 'Deleted' }); },
  });

  const openCreate = (prefillDate?: string) => {
    setEditId(null);
    setForm({ ...emptyForm, startDate: prefillDate || '', endDate: prefillDate || '' });
    setOpen(true);
  };
  const openEdit = (ev: CalendarEvent) => {
    setEditId(ev._id);
    setForm({ ...ev, startDate: ev.startDate ? ev.startDate.slice(0, 10) : '', endDate: ev.endDate ? ev.endDate.slice(0, 10) : '' });
    setOpen(true);
  };
  const submit = () => {
    if (!form.title?.trim()) { toast({ title: 'Title is required', variant: 'destructive' }); return; }
    if (!form.startDate) { toast({ title: 'Start date is required', variant: 'destructive' }); return; }
    const payload: any = { ...form };
    if (!payload.endDate) delete payload.endDate;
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
        <PageHeader title="Academic Calendar" subtitle="Manage holidays, events, exams and meetings." icon={CalendarDays}>
          <Button onClick={() => openCreate()}><Plus className="h-4 w-4 mr-1" /> New Event</Button>
        </PageHeader>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            <Badge
              variant="outline"
              className={`cursor-pointer ${typeFilter === '' ? 'ring-1 ring-primary' : ''}`}
              onClick={() => setTypeFilter('')}
            >
              All
            </Badge>
            {TYPES.map((t) => (
              <Badge key={t} variant="outline" className={`cursor-pointer ${typeFilter === t ? 'ring-1 ring-primary' : ''}`} onClick={() => setTypeFilter(t)}>{t}</Badge>
            ))}
          </div>
          <Tabs value={viewMode} onValueChange={(v) => setViewMode(v as 'calendar' | 'list')}>
            <TabsList>
              <TabsTrigger value="calendar" className="gap-1.5"><CalendarDays className="h-4 w-4" /> Calendar</TabsTrigger>
              <TabsTrigger value="list" className="gap-1.5"><List className="h-4 w-4" /> List</TabsTrigger>
            </TabsList>
          </Tabs>
        </div>

        {isLoading ? (
          <div className="flex justify-center py-10"><Loader2 className="h-6 w-6 animate-spin" /></div>
        ) : viewMode === 'calendar' ? (
          /* Always show the calendar grid — even when there are no events */
          <AcademicCalendarMonthView
            events={rows}
            onDateClick={(dateStr) => openCreate(dateStr)}
          />
        ) : (
          <Card>
            <CardContent className="p-0">
              {rows.length === 0 ? (
                <div className="text-center py-16 text-muted-foreground text-sm">
                  <CalendarDays className="h-10 w-10 mx-auto mb-3 opacity-30" />
                  <p className="font-medium">No events yet</p>
                  <p className="text-xs mt-1">Click <strong>New Event</strong> to add the first one.</p>
                </div>
              ) : (
                <><BulkActionBar count={selection.count} onClear={selection.clear}><Button size="sm" variant="destructive" className="h-7 gap-1" onClick={handleBulkDelete}><Trash2 className="h-3.5 w-3.5" /> Delete</Button></BulkActionBar>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-10"><Checkbox checked={selection.allSelected(rows)} onCheckedChange={() => selection.toggleAll(rows)} aria-label="Select all" /></TableHead><TableHead>Title</TableHead>
                      <TableHead>Type</TableHead>
                      <TableHead>Start</TableHead>
                      <TableHead>End</TableHead>
                      <TableHead>Audience</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rows.map((ev) => (
                      <TableRow key={ev._id}><TableCell className="w-10" onClick={e => e.stopPropagation()}><Checkbox checked={selection.isSelected(ev)} onCheckedChange={() => selection.toggle(ev)} aria-label="Select row" /></TableCell>
                        <TableCell className="font-medium">{ev.title}{ev.location ? <span className="text-xs text-muted-foreground"> · {ev.location}</span> : null}</TableCell>
                        <TableCell><Badge className={typeColors[ev.type]}>{ev.type}</Badge></TableCell>
                        <TableCell className="text-sm">{ev.startDate ? new Date(ev.startDate).toLocaleDateString() : '—'}</TableCell>
                        <TableCell className="text-sm">{ev.endDate ? new Date(ev.endDate).toLocaleDateString() : '—'}</TableCell>
                        <TableCell className="text-xs">{ev.audience}</TableCell>
                        <TableCell className="text-right space-x-1">
                          <Button size="icon" variant="ghost" onClick={() => openEdit(ev)}><Pencil className="h-4 w-4" /></Button>
                          <Button size="icon" variant="ghost" onClick={() => del.mutate(ev._id)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table></>
              )}
            </CardContent>
          </Card>
        )}
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><CalendarDays className="h-5 w-5" /> {editId ? 'Edit Event' : 'New Event'}</DialogTitle>
          </DialogHeader>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1 sm:col-span-2"><Label>Title *</Label><Input value={form.title || ''} onChange={(e) => setForm({ ...form, title: e.target.value })} /></div>
            <div className="space-y-1">
              <Label>Type</Label>
              <Select value={form.type} onValueChange={(v) => setForm({ ...form, type: v as any, isHoliday: v === 'holiday' })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{TYPES.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label>Audience</Label>
              <Select value={form.audience} onValueChange={(v) => setForm({ ...form, audience: v as any })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{AUDIENCES.map((a) => <SelectItem key={a} value={a}>{a}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1"><Label>Start Date *</Label><Input type="date" value={form.startDate || ''} onChange={(e) => setForm({ ...form, startDate: e.target.value })} /></div>
            <div className="space-y-1"><Label>End Date</Label><Input type="date" value={form.endDate || ''} onChange={(e) => setForm({ ...form, endDate: e.target.value })} /></div>
            <div className="space-y-1 sm:col-span-2"><Label>Location</Label><Input value={form.location || ''} onChange={(e) => setForm({ ...form, location: e.target.value })} /></div>
            <div className="space-y-1 sm:col-span-2"><Label>Description</Label><Textarea rows={2} value={form.description || ''} onChange={(e) => setForm({ ...form, description: e.target.value })} /></div>
            <label className="flex items-center gap-2 sm:col-span-2 text-sm">
              <Checkbox checked={!!form.isHoliday} onCheckedChange={(v) => setForm({ ...form, isHoliday: v === true })} /> Mark as holiday (non-working day)
            </label>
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
