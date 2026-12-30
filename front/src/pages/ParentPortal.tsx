import { useState, useEffect } from 'react';
import { AppLayout } from '@/components/layout/AppLayout';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Loader2, Users, CalendarCheck, BookMarked, Wallet, Library as LibraryIcon } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { useQuery } from '@tanstack/react-query';
import parentService, { ParentChild } from '@/services/parentService';
import { useCurrency } from '@/hooks/useCurrency';
import { formatDate } from '@/lib/utils';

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
  const { formatCurrency } = useCurrency();
  const d = data?.data;
  if (isLoading) return <div className="flex justify-center py-8"><Loader2 className="h-5 w-5 animate-spin" /></div>;
  if (!d) return <p className="text-sm text-muted-foreground py-4">No fee data.</p>;
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-3 gap-2">
        <Card><CardContent className="p-3 text-center"><div className="text-lg font-bold">{formatCurrency(d.summary.totalDue)}</div><div className="text-xs text-muted-foreground">Fees per month</div></CardContent></Card>
        <Card><CardContent className="p-3 text-center"><div className="text-lg font-bold text-green-600">{formatCurrency(d.summary.totalPaid)}</div><div className="text-xs text-muted-foreground">Paid</div></CardContent></Card>
        <Card><CardContent className="p-3 text-center"><div className="text-lg font-bold text-red-600">{formatCurrency(d.summary.balance)}</div><div className="text-xs text-muted-foreground">Due for {d.feeMonth}</div></CardContent></Card>
      </div>
      {d.payments?.length > 0 && (
        <Card><CardContent className="p-0">
          <Table>
            <TableHeader><TableRow><TableHead>Date</TableHead><TableHead>Receipt</TableHead><TableHead>Amount</TableHead></TableRow></TableHeader>
            <TableBody>
              {d.payments.map((p: any) => (
                <TableRow key={p._id}><TableCell className="text-sm">{formatDate(p.paymentDate)}</TableCell><TableCell className="text-xs font-mono">{p.receiptNo || '—'}</TableCell><TableCell>{formatCurrency(p.totalAmount)}</TableCell></TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent></Card>
      )}
    </div>
  );
}

function ChildBooks({ childId }: { childId: string }) {
  const { data, isLoading } = useQuery({ queryKey: ['parent-books', childId], queryFn: () => parentService.getBooks(childId) });
  const d = data?.data;
  const issues: any[] = d?.issues || [];
  if (isLoading) return <div className="flex justify-center py-8"><Loader2 className="h-5 w-5 animate-spin" /></div>;
  if (!d || issues.length === 0) return <p className="text-sm text-muted-foreground py-4">No library books borrowed yet.</p>;
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <Card><CardContent className="p-3 text-center"><div className="text-xl font-bold">{d.summary.total}</div><div className="text-xs text-muted-foreground">Total Borrowed</div></CardContent></Card>
        <Card><CardContent className="p-3 text-center"><div className="text-xl font-bold text-blue-600">{d.summary.issued}</div><div className="text-xs text-muted-foreground">Currently Out</div></CardContent></Card>
        <Card><CardContent className="p-3 text-center"><div className="text-xl font-bold text-green-600">{d.summary.returned}</div><div className="text-xs text-muted-foreground">Returned</div></CardContent></Card>
        <Card><CardContent className="p-3 text-center"><div className="text-xl font-bold text-amber-600">{d.summary.overdue}</div><div className="text-xs text-muted-foreground">Overdue</div></CardContent></Card>
      </div>
      <Card><CardContent className="p-0">
        <Table>
          <TableHeader><TableRow><TableHead>Book</TableHead><TableHead>Issued</TableHead><TableHead>Due</TableHead><TableHead>Returned</TableHead><TableHead>Status</TableHead></TableRow></TableHeader>
          <TableBody>
            {issues.map((i) => {
              const overdue = i.status === 'issued' && i.dueDate && new Date(i.dueDate) < new Date();
              return (
                <TableRow key={i._id}>
                  <TableCell className="font-medium">{i.bookTitle}{i.bookAuthor ? <span className="text-muted-foreground text-xs"> · {i.bookAuthor}</span> : null}</TableCell>
                  <TableCell className="text-sm">{i.issueDate ? new Date(i.issueDate).toLocaleDateString() : '—'}</TableCell>
                  <TableCell className="text-sm">{i.dueDate ? new Date(i.dueDate).toLocaleDateString() : '—'}{overdue ? <span className="text-amber-600 text-xs"> (overdue)</span> : null}</TableCell>
                  <TableCell className="text-sm">{i.returnDate ? new Date(i.returnDate).toLocaleDateString() : '—'}</TableCell>
                  <TableCell><Badge className={i.status === 'returned' ? 'bg-green-50 text-green-700' : i.status === 'lost' ? 'bg-red-50 text-red-700' : 'bg-blue-50 text-blue-700'}>{i.status}</Badge></TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </CardContent></Card>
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
      <div className="font-inter space-y-6">
        <PageHeader title="Parent Portal" subtitle="View your children's attendance, marks, fees and library books." icon={Users} />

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
                  <TabsTrigger value="books"><LibraryIcon className="h-4 w-4 mr-1" /> Library</TabsTrigger>
                </TabsList>
                <TabsContent value="attendance"><ChildAttendance childId={activeChild} /></TabsContent>
                <TabsContent value="marks"><ChildMarks childId={activeChild} /></TabsContent>
                <TabsContent value="fees"><ChildFees childId={activeChild} /></TabsContent>
                <TabsContent value="books"><ChildBooks childId={activeChild} /></TabsContent>
              </Tabs>
            )}
          </>
        )}
      </div>
    </AppLayout>
  );
}
