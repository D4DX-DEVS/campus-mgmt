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
import { Loader2, Plus, Trash2, Pencil, BedDouble, LogOut } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { hostelService, HostelRoom, HostelAllocation } from '@/services/operationsService';
import { useBranchContext } from '@/contexts/BranchContext';
import StudentPicker from '@/components/operations/StudentPicker';

const emptyRoom: Partial<HostelRoom> = { roomNumber: '', block: '', floor: '', type: 'boys', capacity: 1, monthlyFee: 0, status: 'active', notes: '' };

export default function Hostel() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { selectedBranchId } = useBranchContext();

  // Rooms
  const [roomOpen, setRoomOpen] = useState(false);
  const [roomEditId, setRoomEditId] = useState<string | null>(null);
  const [roomForm, setRoomForm] = useState<Partial<HostelRoom>>(emptyRoom);

  // Allocations
  const [allocOpen, setAllocOpen] = useState(false);
  const [allocStudent, setAllocStudent] = useState({ id: '', name: '' });
  const [allocRoomId, setAllocRoomId] = useState('');
  const [allocFeeStatus, setAllocFeeStatus] = useState('pending');

  const roomsQ = useQuery({ queryKey: ['hostel-rooms', selectedBranchId], queryFn: () => hostelService.getRooms() });
  const allocQ = useQuery({ queryKey: ['hostel-allocs', selectedBranchId], queryFn: () => hostelService.getAllocations({ status: 'active' }) });
  const rooms: HostelRoom[] = roomsQ.data?.data || [];
  const allocs: HostelAllocation[] = allocQ.data?.data || [];

  const roomUpsert = useMutation({
    mutationFn: (p: Partial<HostelRoom>) => (roomEditId ? hostelService.updateRoom(roomEditId, p) : hostelService.createRoom(p)),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['hostel-rooms'] }); toast({ title: roomEditId ? 'Room updated' : 'Room added' }); setRoomOpen(false); },
    onError: (e: any) => toast({ title: 'Error', description: e?.response?.data?.message || 'Failed', variant: 'destructive' }),
  });
  const roomDel = useMutation({
    mutationFn: (id: string) => hostelService.removeRoom(id),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['hostel-rooms'] }); toast({ title: 'Deleted' }); },
    onError: (e: any) => toast({ title: 'Error', description: e?.response?.data?.message || 'Failed', variant: 'destructive' }),
  });
  const allocCreate = useMutation({
    mutationFn: (p: any) => hostelService.createAllocation(p),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['hostel-allocs'] }); queryClient.invalidateQueries({ queryKey: ['hostel-rooms'] }); toast({ title: 'Allocated' }); setAllocOpen(false); },
    onError: (e: any) => toast({ title: 'Error', description: e?.response?.data?.message || 'Failed', variant: 'destructive' }),
  });
  const allocVacate = useMutation({
    mutationFn: (id: string) => hostelService.updateAllocation(id, { status: 'vacated' }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['hostel-allocs'] }); queryClient.invalidateQueries({ queryKey: ['hostel-rooms'] }); toast({ title: 'Vacated' }); },
  });

  const openRoomCreate = () => { setRoomEditId(null); setRoomForm(emptyRoom); setRoomOpen(true); };
  const openRoomEdit = (r: HostelRoom) => { setRoomEditId(r._id); setRoomForm(r); setRoomOpen(true); };
  const submitRoom = () => {
    if (!roomForm.roomNumber?.trim()) { toast({ title: 'Room number is required', variant: 'destructive' }); return; }
    roomUpsert.mutate(roomForm);
  };
  const openAlloc = () => { setAllocStudent({ id: '', name: '' }); setAllocRoomId(''); setAllocFeeStatus('pending'); setAllocOpen(true); };
  const submitAlloc = () => {
    if (!allocStudent.id) { toast({ title: 'Select a student', variant: 'destructive' }); return; }
    if (!allocRoomId) { toast({ title: 'Select a room', variant: 'destructive' }); return; }
    allocCreate.mutate({ studentId: allocStudent.id, roomId: allocRoomId, feeStatus: allocFeeStatus });
  };

  const availableRooms = rooms.filter((r) => r.status === 'active' && r.occupied < r.capacity);

  return (
    <AppLayout>
      <div className="font-inter space-y-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Hostel Management</h1>
          <p className="text-sm text-muted-foreground">Manage hostel rooms and student allocations.</p>
        </div>

        <Tabs defaultValue="allocations">
          <TabsList>
            <TabsTrigger value="allocations">Allocations</TabsTrigger>
            <TabsTrigger value="rooms">Rooms</TabsTrigger>
          </TabsList>

          <TabsContent value="allocations" className="space-y-3">
            <div className="flex justify-end"><Button onClick={openAlloc}><Plus className="h-4 w-4 mr-1" /> Allocate Student</Button></div>
            <Card><CardContent className="p-0">
              {allocQ.isLoading ? <div className="flex justify-center py-10"><Loader2 className="h-6 w-6 animate-spin" /></div>
                : allocs.length === 0 ? <div className="text-center py-10 text-muted-foreground text-sm">No active allocations.</div>
                : (
                  <Table>
                    <TableHeader><TableRow><TableHead>Student</TableHead><TableHead>Room</TableHead><TableHead>Allocated</TableHead><TableHead>Fee</TableHead><TableHead className="text-right">Actions</TableHead></TableRow></TableHeader>
                    <TableBody>
                      {allocs.map((a) => (
                        <TableRow key={a._id}>
                          <TableCell className="font-medium">{a.studentName}</TableCell>
                          <TableCell>{a.roomNumber}</TableCell>
                          <TableCell className="text-sm">{a.allocatedDate ? new Date(a.allocatedDate).toLocaleDateString() : '—'}</TableCell>
                          <TableCell><Badge variant="outline">{a.feeStatus}</Badge></TableCell>
                          <TableCell className="text-right"><Button size="sm" variant="ghost" onClick={() => allocVacate.mutate(a._id)}><LogOut className="h-4 w-4 mr-1" /> Vacate</Button></TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
            </CardContent></Card>
          </TabsContent>

          <TabsContent value="rooms" className="space-y-3">
            <div className="flex justify-end"><Button onClick={openRoomCreate}><Plus className="h-4 w-4 mr-1" /> New Room</Button></div>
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
                          <TableCell className="text-sm">{r.monthlyFee ? `₹${r.monthlyFee}` : '—'}</TableCell>
                          <TableCell className="text-right space-x-1">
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
              <Select value={allocRoomId} onValueChange={setAllocRoomId}>
                <SelectTrigger><SelectValue placeholder="Select an available room" /></SelectTrigger>
                <SelectContent>
                  {availableRooms.length === 0 ? <div className="px-3 py-2 text-sm text-muted-foreground">No rooms with free space</div>
                    : availableRooms.map((r) => <SelectItem key={r._id} value={r._id}>{r.roomNumber} ({r.type}) — {r.occupied}/{r.capacity}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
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
    </AppLayout>
  );
}
