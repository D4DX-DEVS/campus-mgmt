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
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Loader2, Plus, Trash2, Pencil, BedDouble, BedSingle, LogOut, DoorOpen, Users, Wallet, Wrench, Receipt, Percent } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { StatCard, StatGrid } from '@/components/common/StatCard';
import { useToast } from '@/hooks/use-toast';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { hostelService, HostelRoom, HostelAllocation, HostelBed, HostelOverview, HostelFeeRow } from '@/services/operationsService';
import { useBranchContext } from '@/contexts/BranchContext';
import { useCurrency } from '@/hooks/useCurrency';
import StudentPicker from '@/components/operations/StudentPicker';
import { cn } from '@/lib/utils';

const emptyRoom: Partial<HostelRoom> = { roomNumber: '', block: '', floor: '', type: 'boys', capacity: 1, monthlyFee: 0, status: 'active', notes: '' };

const currentMonth = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};

export default function Hostel() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { selectedBranchId } = useBranchContext();
  const { formatCurrency } = useCurrency();

  // Rooms
  const [roomOpen, setRoomOpen] = useState(false);
  const [roomEditId, setRoomEditId] = useState<string | null>(null);
  const [roomForm, setRoomForm] = useState<Partial<HostelRoom>>(emptyRoom);

  // Beds management
  const [bedsRoom, setBedsRoom] = useState<HostelRoom | null>(null);

  // Allocations
  const [allocOpen, setAllocOpen] = useState(false);
  const [allocStudent, setAllocStudent] = useState({ id: '', name: '' });
  const [allocRoomId, setAllocRoomId] = useState('');
  const [allocBedId, setAllocBedId] = useState('');
  const [allocFeeStatus, setAllocFeeStatus] = useState('pending');

  // Overview filter
  const [typeFilter, setTypeFilter] = useState<string>('all');

  // Fees
  const [feeMonth, setFeeMonth] = useState(currentMonth());
  const [collectFor, setCollectFor] = useState<HostelFeeRow | null>(null);
  const [collectAmount, setCollectAmount] = useState('');
  const [collectMethod, setCollectMethod] = useState('cash');
  const [collectRemarks, setCollectRemarks] = useState('');

  const overviewQ = useQuery({
    queryKey: ['hostel-overview', selectedBranchId, typeFilter],
    queryFn: () => hostelService.getOverview(typeFilter !== 'all' ? { type: typeFilter } : undefined),
  });
  const roomsQ = useQuery({ queryKey: ['hostel-rooms', selectedBranchId], queryFn: () => hostelService.getRooms() });
  const allocQ = useQuery({ queryKey: ['hostel-allocs', selectedBranchId], queryFn: () => hostelService.getAllocations({ status: 'active' }) });
  const feesQ = useQuery({
    queryKey: ['hostel-fees', selectedBranchId, feeMonth],
    queryFn: () => hostelService.getFees({ feeMonth }),
  });
  const allocBedsQ = useQuery({
    queryKey: ['hostel-beds', allocRoomId],
    queryFn: () => hostelService.getBeds({ roomId: allocRoomId, status: 'available' }),
    enabled: !!allocRoomId,
  });
  const manageBedsQ = useQuery({
    queryKey: ['hostel-beds-manage', bedsRoom?._id],
    queryFn: () => hostelService.getBeds({ roomId: bedsRoom!._id }),
    enabled: !!bedsRoom,
  });

  const overview: HostelOverview | undefined = overviewQ.data?.data;
  const rooms: HostelRoom[] = roomsQ.data?.data || [];
  const allocs: HostelAllocation[] = allocQ.data?.data || [];
  const feeRows: HostelFeeRow[] = feesQ.data?.data || [];
  const allocBeds: HostelBed[] = allocBedsQ.data?.data || [];
  const manageBeds: HostelBed[] = manageBedsQ.data?.data || [];

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ['hostel-overview'] });
    queryClient.invalidateQueries({ queryKey: ['hostel-rooms'] });
    queryClient.invalidateQueries({ queryKey: ['hostel-allocs'] });
    queryClient.invalidateQueries({ queryKey: ['hostel-fees'] });
    queryClient.invalidateQueries({ queryKey: ['hostel-beds'] });
    queryClient.invalidateQueries({ queryKey: ['hostel-beds-manage'] });
  };

  const roomUpsert = useMutation({
    mutationFn: (p: Partial<HostelRoom>) => (roomEditId ? hostelService.updateRoom(roomEditId, p) : hostelService.createRoom(p)),
    onSuccess: () => { invalidateAll(); toast({ title: roomEditId ? 'Room updated' : 'Room added' }); setRoomOpen(false); },
    onError: (e: any) => toast({ title: 'Error', description: e?.response?.data?.message || 'Failed', variant: 'destructive' }),
  });
  const roomDel = useMutation({
    mutationFn: (id: string) => hostelService.removeRoom(id),
    onSuccess: () => { invalidateAll(); toast({ title: 'Deleted' }); },
    onError: (e: any) => toast({ title: 'Error', description: e?.response?.data?.message || 'Failed', variant: 'destructive' }),
  });
  const allocCreate = useMutation({
    mutationFn: (p: any) => hostelService.createAllocation(p),
    onSuccess: () => { invalidateAll(); toast({ title: 'Allocated' }); setAllocOpen(false); },
    onError: (e: any) => toast({ title: 'Error', description: e?.response?.data?.message || 'Failed', variant: 'destructive' }),
  });
  const allocVacate = useMutation({
    mutationFn: (id: string) => hostelService.updateAllocation(id, { status: 'vacated' }),
    onSuccess: () => { invalidateAll(); toast({ title: 'Vacated' }); },
  });
  const bedUpdate = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<HostelBed> }) => hostelService.updateBed(id, data),
    onSuccess: () => { invalidateAll(); toast({ title: 'Bed updated' }); },
    onError: (e: any) => toast({ title: 'Error', description: e?.response?.data?.message || 'Failed', variant: 'destructive' }),
  });
  const collectFee = useMutation({
    mutationFn: (p: any) => hostelService.collectFee(p),
    onSuccess: (res: any) => { invalidateAll(); toast({ title: 'Fee collected', description: res?.message }); setCollectFor(null); },
    onError: (e: any) => toast({ title: 'Error', description: e?.response?.data?.message || 'Failed', variant: 'destructive' }),
  });

  const openRoomCreate = () => { setRoomEditId(null); setRoomForm(emptyRoom); setRoomOpen(true); };
  const openRoomEdit = (r: HostelRoom) => { setRoomEditId(r._id); setRoomForm(r); setRoomOpen(true); };
  const submitRoom = () => {
    if (!roomForm.roomNumber?.trim()) { toast({ title: 'Room number is required', variant: 'destructive' }); return; }
    roomUpsert.mutate(roomForm);
  };
  const openAlloc = () => { setAllocStudent({ id: '', name: '' }); setAllocRoomId(''); setAllocBedId(''); setAllocFeeStatus('pending'); setAllocOpen(true); };
  const submitAlloc = () => {
    if (!allocStudent.id) { toast({ title: 'Select a student', variant: 'destructive' }); return; }
    if (!allocRoomId) { toast({ title: 'Select a room', variant: 'destructive' }); return; }
    allocCreate.mutate({ studentId: allocStudent.id, roomId: allocRoomId, bedId: allocBedId || undefined, feeStatus: allocFeeStatus });
  };
  const openCollect = (row: HostelFeeRow) => {
    setCollectFor(row);
    setCollectAmount(String(row.monthlyFee || ''));
    setCollectMethod('cash');
    setCollectRemarks('');
  };
  const submitCollect = () => {
    if (!collectFor) return;
    const amount = Number(collectAmount);
    if (!amount || amount <= 0) { toast({ title: 'Enter a valid amount', variant: 'destructive' }); return; }
    collectFee.mutate({ allocationId: collectFor.allocationId, amount, feeMonth, paymentMethod: collectMethod, remarks: collectRemarks || undefined });
  };

  const availableRooms = rooms.filter((r) => r.status === 'active' && r.occupied < r.capacity);
  const summary = overview?.summary;

  return (
    <AppLayout>
      <div className="font-inter space-y-6">
        <PageHeader
          title="Hostel Management"
          subtitle="Rooms, bed spaces, allocations and hostel fee collection."
          icon={BedDouble}
        >
          <div className="flex gap-2">
            <Button variant="outline" onClick={openRoomCreate}><Plus className="h-4 w-4 mr-1" /> New Room</Button>
            <Button onClick={openAlloc}><Plus className="h-4 w-4 mr-1" /> Allocate Student</Button>
          </div>
        </PageHeader>

        <StatGrid columns={6}>
          <StatCard label="Rooms" value={summary?.totalRooms ?? '—'} icon={DoorOpen} tone="blue" />
          <StatCard label="Total Beds" value={summary?.totalBeds ?? '—'} icon={BedSingle} tone="indigo" />
          <StatCard label="Occupied" value={summary?.occupiedBeds ?? '—'} icon={Users} tone="purple" sub={summary ? `${summary.activeAllocations} active allocations` : undefined} />
          <StatCard label="Available" value={summary?.availableBeds ?? '—'} icon={BedDouble} tone="green" sub={summary?.maintenanceBeds ? `${summary.maintenanceBeds} under maintenance` : undefined} />
          <StatCard label="Occupancy" value={summary ? `${summary.occupancyRate}%` : '—'} icon={Percent} tone="orange" />
          <StatCard label="Fees Pending" value={summary?.feePending ?? '—'} icon={Wallet} tone={summary?.feePending ? 'red' : 'green'} />
        </StatGrid>

        <Tabs defaultValue="overview">
          <TabsList>
            <TabsTrigger value="overview">Overview</TabsTrigger>
            <TabsTrigger value="allocations">Allocations</TabsTrigger>
            <TabsTrigger value="rooms">Rooms</TabsTrigger>
            <TabsTrigger value="fees">Fees</TabsTrigger>
          </TabsList>

          <TabsContent value="overview" className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              {['all', 'boys', 'girls', 'staff'].map((t) => (
                <Button key={t} size="sm" variant={typeFilter === t ? 'default' : 'outline'} className="rounded-full capitalize" onClick={() => setTypeFilter(t)}>{t === 'all' ? 'All' : t}</Button>
              ))}
              <div className="ml-auto flex items-center gap-3 text-xs text-muted-foreground">
                <span className="flex items-center gap-1"><span className="h-3 w-3 rounded-sm border border-emerald-300 bg-emerald-50" /> Available</span>
                <span className="flex items-center gap-1"><span className="h-3 w-3 rounded-sm bg-primary" /> Occupied</span>
                <span className="flex items-center gap-1"><span className="h-3 w-3 rounded-sm border border-amber-300 bg-amber-100" /> Maintenance</span>
              </div>
            </div>
            {overviewQ.isLoading ? <div className="flex justify-center py-10"><Loader2 className="h-6 w-6 animate-spin" /></div>
              : !overview || overview.rooms.length === 0 ? <Card><CardContent className="text-center py-10 text-muted-foreground text-sm">No rooms yet. Create a room to see the bed map here.</CardContent></Card>
              : (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                  {overview.rooms.map((room) => (
                    <Card key={room._id} className="rounded-xl">
                      <CardContent className="p-4 space-y-3">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="font-semibold">Room {room.roomNumber}</p>
                            <p className="text-xs text-muted-foreground">{[room.block && `Block ${room.block}`, room.floor && `Floor ${room.floor}`].filter(Boolean).join(' · ') || '—'}</p>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <Badge variant="outline" className="capitalize">{room.type}</Badge>
                            <Badge variant={room.available > 0 ? 'secondary' : 'destructive'}>{room.available > 0 ? `${room.available} free` : 'Full'}</Badge>
                          </div>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {room.beds.map((bed) => (
                            <span
                              key={bed._id}
                              title={bed.status === 'occupied' ? `${bed.studentName} (fee ${bed.feeStatus || '—'})` : bed.status === 'maintenance' ? `Maintenance${bed.notes ? `: ${bed.notes}` : ''}` : 'Available'}
                              className={cn(
                                'inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium',
                                bed.status === 'occupied' && 'bg-primary text-primary-foreground',
                                bed.status === 'available' && 'border border-emerald-300 bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400',
                                bed.status === 'maintenance' && 'border border-amber-300 bg-amber-100 text-amber-800 dark:bg-amber-500/10 dark:text-amber-400'
                              )}
                            >
                              <BedSingle className="h-3 w-3" /> {bed.bedNumber}{bed.studentName ? ` · ${bed.studentName.split(' ')[0]}` : ''}
                            </span>
                          ))}
                        </div>
                        <div className="flex items-center justify-between text-xs text-muted-foreground">
                          <span>{room.occupied}/{room.capacity} occupied</span>
                          <span>{room.monthlyFee ? `${formatCurrency(room.monthlyFee)}/month` : 'No fee set'}</span>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}
          </TabsContent>

          <TabsContent value="allocations" className="space-y-3">
            <Card><CardContent className="p-0">
              {allocQ.isLoading ? <div className="flex justify-center py-10"><Loader2 className="h-6 w-6 animate-spin" /></div>
                : allocs.length === 0 ? <div className="text-center py-10 text-muted-foreground text-sm">No active allocations.</div>
                : (
                  <Table>
                    <TableHeader><TableRow><TableHead>Student</TableHead><TableHead>Room</TableHead><TableHead>Bed</TableHead><TableHead>Allocated</TableHead><TableHead>Fee</TableHead><TableHead className="text-right">Actions</TableHead></TableRow></TableHeader>
                    <TableBody>
                      {allocs.map((a) => (
                        <TableRow key={a._id}>
                          <TableCell className="font-medium">{a.studentName}</TableCell>
                          <TableCell>{a.roomNumber}</TableCell>
                          <TableCell>{a.bedNumber ? <Badge variant="outline"><BedSingle className="h-3 w-3 mr-1" />{a.bedNumber}</Badge> : '—'}</TableCell>
                          <TableCell className="text-sm">{a.allocatedDate ? new Date(a.allocatedDate).toLocaleDateString() : '—'}</TableCell>
                          <TableCell><Badge variant={a.feeStatus === 'paid' ? 'secondary' : 'outline'}>{a.feeStatus}</Badge></TableCell>
                          <TableCell className="text-right"><Button size="sm" variant="ghost" onClick={() => allocVacate.mutate(a._id)}><LogOut className="h-4 w-4 mr-1" /> Vacate</Button></TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
            </CardContent></Card>
          </TabsContent>

          <TabsContent value="rooms" className="space-y-3">
            <Card><CardContent className="p-0">
              {roomsQ.isLoading ? <div className="flex justify-center py-10"><Loader2 className="h-6 w-6 animate-spin" /></div>
                : rooms.length === 0 ? <div className="text-center py-10 text-muted-foreground text-sm">No rooms yet.</div>
                : (
                  <Table>
                    <TableHeader><TableRow><TableHead>Room</TableHead><TableHead>Block/Floor</TableHead><TableHead>Type</TableHead><TableHead>Occupancy</TableHead><TableHead>Fee</TableHead><TableHead className="text-right">Actions</TableHead></TableRow></TableHeader>
                    <TableBody>
                      {rooms.map((r) => (
                        <TableRow key={r._id}>
                          <TableCell className="font-medium">{r.roomNumber}</TableCell>
                          <TableCell className="text-sm">{[r.block, r.floor].filter(Boolean).join(' / ') || '—'}</TableCell>
                          <TableCell><Badge variant="outline">{r.type}</Badge></TableCell>
                          <TableCell><span className={r.occupied >= r.capacity ? 'text-destructive font-medium' : ''}>{r.occupied}/{r.capacity}</span></TableCell>
                          <TableCell className="text-sm">{r.monthlyFee ? formatCurrency(r.monthlyFee) : '—'}</TableCell>
                          <TableCell className="text-right space-x-1">
                            <Button size="sm" variant="outline" onClick={() => setBedsRoom(r)}><BedSingle className="h-4 w-4 mr-1" /> Beds</Button>
                            <Button size="icon" variant="ghost" onClick={() => openRoomEdit(r)}><Pencil className="h-4 w-4" /></Button>
                            <Button size="icon" variant="ghost" onClick={() => roomDel.mutate(r._id)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
            </CardContent></Card>
          </TabsContent>

          <TabsContent value="fees" className="space-y-3">
            <div className="flex items-center gap-2">
              <Label className="text-sm text-muted-foreground">Month</Label>
              <Input type="month" className="w-44" value={feeMonth} onChange={(e) => setFeeMonth(e.target.value)} />
            </div>
            <Card><CardContent className="p-0">
              {feesQ.isLoading ? <div className="flex justify-center py-10"><Loader2 className="h-6 w-6 animate-spin" /></div>
                : feeRows.length === 0 ? <div className="text-center py-10 text-muted-foreground text-sm">No active hostelers. Allocate students to collect hostel fees.</div>
                : (
                  <Table>
                    <TableHeader><TableRow><TableHead>Student</TableHead><TableHead>Room / Bed</TableHead><TableHead>Monthly Fee</TableHead><TableHead>Paid ({feeMonth})</TableHead><TableHead>Status</TableHead><TableHead className="text-right">Actions</TableHead></TableRow></TableHeader>
                    <TableBody>
                      {feeRows.map((row) => (
                        <TableRow key={row.allocationId}>
                          <TableCell className="font-medium">{row.studentName}</TableCell>
                          <TableCell className="text-sm">{row.roomNumber}{row.bedNumber ? ` / Bed ${row.bedNumber}` : ''}</TableCell>
                          <TableCell>{row.monthlyFee ? formatCurrency(row.monthlyFee) : '—'}</TableCell>
                          <TableCell>{row.paidAmount ? formatCurrency(row.paidAmount) : '—'}</TableCell>
                          <TableCell>
                            {row.paid
                              ? <Badge variant="secondary" className="bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400">Paid</Badge>
                              : <Badge variant="outline" className="border-amber-300 text-amber-700 dark:text-amber-400">Pending</Badge>}
                          </TableCell>
                          <TableCell className="text-right">
                            <Button size="sm" variant={row.paid ? 'ghost' : 'default'} disabled={!!row.paid} onClick={() => openCollect(row)}>
                              <Receipt className="h-4 w-4 mr-1" /> {row.paid ? 'Collected' : 'Collect Fee'}
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
            </CardContent></Card>
          </TabsContent>
        </Tabs>
      </div>

      {/* Room dialog */}
      <Dialog open={roomOpen} onOpenChange={setRoomOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle className="flex items-center gap-2"><BedDouble className="h-5 w-5" /> {roomEditId ? 'Edit Room' : 'New Room'}</DialogTitle></DialogHeader>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1"><Label>Room Number *</Label><Input value={roomForm.roomNumber || ''} onChange={(e) => setRoomForm({ ...roomForm, roomNumber: e.target.value })} /></div>
            <div className="space-y-1">
              <Label>Type</Label>
              <Select value={roomForm.type} onValueChange={(v) => setRoomForm({ ...roomForm, type: v as any })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="boys">Boys</SelectItem><SelectItem value="girls">Girls</SelectItem><SelectItem value="staff">Staff</SelectItem></SelectContent>
              </Select>
            </div>
            <div className="space-y-1"><Label>Block</Label><Input value={roomForm.block || ''} onChange={(e) => setRoomForm({ ...roomForm, block: e.target.value })} /></div>
            <div className="space-y-1"><Label>Floor</Label><Input value={roomForm.floor || ''} onChange={(e) => setRoomForm({ ...roomForm, floor: e.target.value })} /></div>
            <div className="space-y-1"><Label>Capacity</Label><Input type="number" min={1} value={roomForm.capacity ?? 1} onChange={(e) => setRoomForm({ ...roomForm, capacity: Number(e.target.value) })} /></div>
            <div className="space-y-1"><Label>Monthly Fee</Label><Input type="number" min={0} value={roomForm.monthlyFee ?? 0} onChange={(e) => setRoomForm({ ...roomForm, monthlyFee: Number(e.target.value) })} /></div>
            <div className="space-y-1 col-span-2"><Label>Notes</Label><Textarea rows={2} value={roomForm.notes || ''} onChange={(e) => setRoomForm({ ...roomForm, notes: e.target.value })} /></div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRoomOpen(false)}>Cancel</Button>
            <Button onClick={submitRoom} disabled={roomUpsert.isPending}>{roomUpsert.isPending && <Loader2 className="h-4 w-4 mr-1 animate-spin" />}Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Allocation dialog */}
      <Dialog open={allocOpen} onOpenChange={setAllocOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>Allocate Student to Room</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <StudentPicker value={allocStudent.id} onChange={(id, name) => setAllocStudent({ id, name })} />
            <div className="space-y-1">
              <Label>Room</Label>
              <Select value={allocRoomId} onValueChange={(v) => { setAllocRoomId(v); setAllocBedId(''); }}>
                <SelectTrigger><SelectValue placeholder="Select an available room" /></SelectTrigger>
                <SelectContent>
                  {availableRooms.length === 0 ? <div className="px-3 py-2 text-sm text-muted-foreground">No rooms with free space</div>
                    : availableRooms.map((r) => <SelectItem key={r._id} value={r._id}>{r.roomNumber} ({r.type}) — {r.occupied}/{r.capacity}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            {allocRoomId && (
              <div className="space-y-1">
                <Label>Bed Space</Label>
                {allocBedsQ.isLoading ? <div className="text-sm text-muted-foreground py-1"><Loader2 className="h-4 w-4 animate-spin inline mr-1" /> Loading beds…</div>
                  : allocBeds.length === 0 ? <p className="text-sm text-muted-foreground">No free beds — first available bed will be assigned automatically.</p>
                  : (
                    <div className="flex flex-wrap gap-1.5">
                      {allocBeds.map((b) => (
                        <Button key={b._id} type="button" size="sm" variant={allocBedId === b._id ? 'default' : 'outline'} className="rounded-md" onClick={() => setAllocBedId(allocBedId === b._id ? '' : b._id)}>
                          <BedSingle className="h-3.5 w-3.5 mr-1" /> {b.bedNumber}
                        </Button>
                      ))}
                    </div>
                  )}
                <p className="text-xs text-muted-foreground">Optional — leave unselected to auto-assign the first free bed.</p>
              </div>
            )}
            <div className="space-y-1">
              <Label>Fee Status</Label>
              <Select value={allocFeeStatus} onValueChange={setAllocFeeStatus}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="pending">Pending</SelectItem><SelectItem value="partial">Partial</SelectItem><SelectItem value="paid">Paid</SelectItem></SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAllocOpen(false)}>Cancel</Button>
            <Button onClick={submitAlloc} disabled={allocCreate.isPending}>{allocCreate.isPending && <Loader2 className="h-4 w-4 mr-1 animate-spin" />}Allocate</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Bed management dialog */}
      <Dialog open={!!bedsRoom} onOpenChange={(open) => { if (!open) setBedsRoom(null); }}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle className="flex items-center gap-2"><BedSingle className="h-5 w-5" /> Beds — Room {bedsRoom?.roomNumber}</DialogTitle></DialogHeader>
          {manageBedsQ.isLoading ? <div className="flex justify-center py-8"><Loader2 className="h-6 w-6 animate-spin" /></div>
            : manageBeds.length === 0 ? <p className="text-sm text-muted-foreground py-4 text-center">No beds. Increase room capacity to add bed spaces.</p>
            : (
              <div className="space-y-2 max-h-80 overflow-y-auto">
                {manageBeds.map((b) => (
                  <div key={b._id} className="flex items-center justify-between rounded-lg border px-3 py-2">
                    <div className="flex items-center gap-2">
                      <BedSingle className="h-4 w-4 text-muted-foreground" />
                      <span className="font-medium text-sm">Bed {b.bedNumber}</span>
                      <Badge variant={b.status === 'occupied' ? 'default' : b.status === 'maintenance' ? 'outline' : 'secondary'} className="capitalize">{b.status}</Badge>
                    </div>
                    {b.status !== 'occupied' && (
                      <Button size="sm" variant="ghost" disabled={bedUpdate.isPending}
                        onClick={() => bedUpdate.mutate({ id: b._id, data: { status: b.status === 'maintenance' ? 'available' : 'maintenance' } })}>
                        <Wrench className="h-4 w-4 mr-1" /> {b.status === 'maintenance' ? 'Mark Available' : 'Maintenance'}
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            )}
          <DialogFooter><Button variant="outline" onClick={() => setBedsRoom(null)}>Close</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Collect fee dialog */}
      <Dialog open={!!collectFor} onOpenChange={(open) => { if (!open) setCollectFor(null); }}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle className="flex items-center gap-2"><Receipt className="h-5 w-5" /> Collect Hostel Fee</DialogTitle></DialogHeader>
          {collectFor && (
            <div className="space-y-3">
              <div className="rounded-lg bg-muted/50 px-3 py-2 text-sm">
                <p className="font-medium">{collectFor.studentName}</p>
                <p className="text-muted-foreground text-xs">Room {collectFor.roomNumber}{collectFor.bedNumber ? ` / Bed ${collectFor.bedNumber}` : ''} · {feeMonth}</p>
              </div>
              <div className="space-y-1"><Label>Amount *</Label><Input type="number" min={0} value={collectAmount} onChange={(e) => setCollectAmount(e.target.value)} /></div>
              <div className="space-y-1">
                <Label>Payment Method</Label>
                <Select value={collectMethod} onValueChange={setCollectMethod}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent><SelectItem value="cash">Cash</SelectItem><SelectItem value="bank">Bank</SelectItem><SelectItem value="online">Online</SelectItem></SelectContent>
                </Select>
              </div>
              <div className="space-y-1"><Label>Remarks</Label><Textarea rows={2} value={collectRemarks} onChange={(e) => setCollectRemarks(e.target.value)} placeholder={`Hostel fee for ${feeMonth}`} /></div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setCollectFor(null)}>Cancel</Button>
            <Button onClick={submitCollect} disabled={collectFee.isPending}>{collectFee.isPending && <Loader2 className="h-4 w-4 mr-1 animate-spin" />}Collect &amp; Generate Receipt</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AppLayout>
  );
}
