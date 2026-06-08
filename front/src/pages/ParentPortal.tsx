import { useState, useEffect } from 'react';
import { AppLayout } from '@/components/layout/AppLayout';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Loader2, Users, CalendarCheck, BookMarked, Wallet } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import parentService, { ParentChild } from '@/services/parentService';

function ChildAttendance({ childId }: { childId: string }) {
  const { data, isLoading } = useQuery({ queryKey: ['parent-att', childId], queryFn: () => parentService.getAttendance(childId) });
  const d = data?.data;
  if (isLoading) return <div className="flex justify-center py-8"><Loader2 className="h-5 w-5 animate-spin" /></div>;
  if (!d) return <p className="text-sm text-muted-foreground py-4">No attendance data.</p>;
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
        <Card><CardContent className="p-3 text-center"><div className="text-xl font-bold">{d.summary.total}</div><div className="text-xs text-muted-foreground">Total</div></CardContent></Card>
        <Card><CardContent className="p-3 text-center"><div className="text-xl font-bold text-green-600">{d.summary.present}</div><div className="text-xs text-muted-foreground">Present</div></CardContent></Card>
        <Card><CardContent className="p-3 text-center"><div className="text-xl font-bold text-red-600">{d.summary.absent}</div><div className="text-xs text-muted-foreground">Absent</div></CardContent></Card>
        <Card><CardContent className="p-3 text-center"><div className="text-xl font-bold text-amber-600">{d.summary.late}</div><div className="text-xs text-muted-foreground">Late</div></CardContent></Card>
        <Card><CardContent className="p-3 text-center"><div className="text-xl font-bold text-blue-600">{d.summary.halfDay}</div><div className="text-xs text-muted-foreground">Half Day</div></CardContent></Card>
      </div>
      <p className="text-xs text-muted-foreground">This month ({d.month}/{d.year}) · {d.className}{d.section ? `-${d.section}` : ''}</p>
    </div>
  );
}

function ChildMarks({ childId }: { childId: string }) {
  const { data, isLoading } = useQuery({ queryKey: ['parent-marks', childId], queryFn: () => parentService.getMarks(childId) });
  const exams = data?.data || [];
  if (isLoading) return <div className="flex justify-center py-8"><Loader2 className="h-5 w-5 animate-spin" /></div>;
  if (exams.length === 0) return <p className="text-sm text-muted-foreground py-4">No marks published yet.</p>;
  return (
    <div className="space-y-4">
      {exams.map((ex: any) => (
        <Card key={ex.examName}>
          <CardHeader className="pb-2"><CardTitle className="text-base">{ex.examName} <span className="text-xs text-muted-foreground">{ex.academicYear}</span></CardTitle></CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader><TableRow><TableHead>Subject</TableHead><TableHead>Mark</TableHead><TableHead>Max</TableHead><TableHead>Grade</TableHead></TableRow></TableHeader>
              <TableBody>
                {ex.subjects.map((s: any, i: number) => (
                  <TableRow key={i}><TableCell>{s.subjectName}</TableCell><TableCell>{s.mark ?? '—'}</TableCell><TableCell>{s.maxMark}</TableCell><TableCell>{s.grade || '—'}</TableCell></TableRow>
                ))}
                <TableRow className="font-semibold"><TableCell>Total</TableCell><TableCell>{ex.total}</TableCell><TableCell>{ex.totalMax}</TableCell><TableCell /></TableRow>
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

function ChildFees({ childId }: { childId: string }) {
  const { data, isLoading } = useQuery({ queryKey: ['parent-fees', childId], queryFn: () => parentService.getFees(childId) });
  const d = data?.data;
  if (isLoading) return <div className="flex justify-center py-8"><Loader2 className="h-5 w-5 animate-spin" /></div>;
  if (!d) return <p className="text-sm text-muted-foreground py-4">No fee data.</p>;
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-3 gap-2">
        <Card><CardContent className="p-3 text-center"><div className="text-lg font-bold">₹{d.summary.totalDue}</div><div className="text-xs text-muted-foreground">Total Due</div></CardContent></Card>
        <Card><CardContent className="p-3 text-center"><div className="text-lg font-bold text-green-600">₹{d.summary.totalPaid}</div><div className="text-xs text-muted-foreground">Paid</div></CardContent></Card>
        <Card><CardContent className="p-3 text-center"><div className="text-lg font-bold text-red-600">₹{d.summary.balance}</div><div className="text-xs text-muted-foreground">Balance</div></CardContent></Card>
      </div>
      {d.payments?.length > 0 && (
        <Card><CardContent className="p-0">
          <Table>
            <TableHeader><TableRow><TableHead>Date</TableHead><TableHead>Receipt</TableHead><TableHead>Amount</TableHead></TableRow></TableHeader>
            <TableBody>
              {d.payments.map((p: any) => (
                <TableRow key={p._id}><TableCell className="text-sm">{p.paymentDate ? new Date(p.paymentDate).toLocaleDateString() : '—'}</TableCell><TableCell className="text-xs font-mono">{p.receiptNo || '—'}</TableCell><TableCell>₹{p.totalAmount}</TableCell></TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent></Card>
      )}
    </div>
  );
}

export default function ParentPortal() {
  const { data, isLoading } = useQuery({ queryKey: ['parent-children'], queryFn: () => parentService.getChildren() });
  const children: ParentChild[] = data?.data || [];
  const [activeChild, setActiveChild] = useState<string>('');

  useEffect(() => {
    if (!activeChild && children.length > 0) setActiveChild(children[0]._id);
  }, [children, activeChild]);

  return (
    <AppLayout>
      <div className="font-inter space-y-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Parent Portal</h1>
          <p className="text-sm text-muted-foreground">View your children's attendance, marks and fees.</p>
        </div>

        {isLoading ? (
          <div className="flex justify-center py-10"><Loader2 className="h-6 w-6 animate-spin" /></div>
        ) : children.length === 0 ? (
          <Card><CardContent className="py-10 text-center text-muted-foreground text-sm"><Users className="h-8 w-8 mx-auto mb-2 opacity-50" />No children are linked to your account yet. Please contact the school office.</CardContent></Card>
        ) : (
          <>
            <div className="flex flex-wrap gap-2">
              {children.map((c) => (
                <Button key={c._id} variant={activeChild === c._id ? 'default' : 'outline'} size="sm" onClick={() => setActiveChild(c._id)}>
                  {c.name}{c.class ? ` · ${c.class}${c.section ? `-${c.section}` : ''}` : ''}
                </Button>
              ))}
            </div>

            {activeChild && (
              <Tabs defaultValue="attendance">
                <TabsList>
                  <TabsTrigger value="attendance"><CalendarCheck className="h-4 w-4 mr-1" /> Attendance</TabsTrigger>
                  <TabsTrigger value="marks"><BookMarked className="h-4 w-4 mr-1" /> Marks</TabsTrigger>
                  <TabsTrigger value="fees"><Wallet className="h-4 w-4 mr-1" /> Fees</TabsTrigger>
                </TabsList>
                <TabsContent value="attendance"><ChildAttendance childId={activeChild} /></TabsContent>
                <TabsContent value="marks"><ChildMarks childId={activeChild} /></TabsContent>
                <TabsContent value="fees"><ChildFees childId={activeChild} /></TabsContent>
              </Tabs>
            )}
          </>
        )}
      </div>
    </AppLayout>
  );
}
