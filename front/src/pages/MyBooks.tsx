import { useQuery } from '@tanstack/react-query';
import { AppLayout } from '@/components/layout/AppLayout';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Loader2, Library as LibraryIcon, BookOpen, CheckCircle2, AlertTriangle } from 'lucide-react';
import { studentPortalApi } from '@/services/studentPortalService';

const statusColors: Record<string, string> = {
  issued: 'bg-blue-50 text-blue-700',
  returned: 'bg-green-50 text-green-700',
  lost: 'bg-red-50 text-red-700',
};

function fmt(d?: string | null) { return d ? new Date(d).toLocaleDateString() : '—'; }

const MyBooks = () => {
  const { data, isLoading } = useQuery({
    queryKey: ['my-books'],
    queryFn: () => studentPortalApi.getMyBooks(),
  });
  const d = data?.data;
  const issues = d?.issues || [];

  return (
    <AppLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">My Library Books</h1>
          <p className="text-muted-foreground mt-1">Books you have borrowed and your reading history.</p>
        </div>

        {isLoading ? (
          <div className="flex items-center justify-center py-12"><Loader2 className="w-8 h-8 animate-spin" /></div>
        ) : !d || issues.length === 0 ? (
          <Card><CardContent className="py-12 text-center text-muted-foreground"><LibraryIcon className="w-8 h-8 mx-auto mb-2 opacity-50" />You have not borrowed any books yet.</CardContent></Card>
        ) : (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <Card><CardContent className="pt-4 pb-4 flex items-center gap-3"><BookOpen className="w-8 h-8 text-blue-600" /><div><p className="text-sm text-muted-foreground">Total</p><p className="text-xl font-bold">{d.summary.total}</p></div></CardContent></Card>
              <Card><CardContent className="pt-4 pb-4 flex items-center gap-3"><BookOpen className="w-8 h-8 text-indigo-600" /><div><p className="text-sm text-muted-foreground">Currently Out</p><p className="text-xl font-bold text-blue-600">{d.summary.issued}</p></div></CardContent></Card>
              <Card><CardContent className="pt-4 pb-4 flex items-center gap-3"><CheckCircle2 className="w-8 h-8 text-green-600" /><div><p className="text-sm text-muted-foreground">Returned</p><p className="text-xl font-bold text-green-600">{d.summary.returned}</p></div></CardContent></Card>
              <Card><CardContent className="pt-4 pb-4 flex items-center gap-3"><AlertTriangle className="w-8 h-8 text-amber-600" /><div><p className="text-sm text-muted-foreground">Overdue</p><p className="text-xl font-bold text-amber-600">{d.summary.overdue}</p></div></CardContent></Card>
            </div>

            <Card><CardContent className="p-0">
              <Table>
                <TableHeader><TableRow><TableHead>Book</TableHead><TableHead>Author</TableHead><TableHead>Issued</TableHead><TableHead>Due</TableHead><TableHead>Returned</TableHead><TableHead>Status</TableHead><TableHead>Fine</TableHead></TableRow></TableHeader>
                <TableBody>
                  {issues.map((i) => {
                    const overdue = i.status === 'issued' && i.dueDate && new Date(i.dueDate) < new Date();
                    return (
                      <TableRow key={i._id} className={overdue ? 'bg-amber-50/40' : ''}>
                        <TableCell className="font-medium">{i.bookTitle}</TableCell>
                        <TableCell className="text-sm">{i.bookAuthor || '—'}</TableCell>
                        <TableCell className="text-sm">{fmt(i.issueDate)}</TableCell>
                        <TableCell className="text-sm">{fmt(i.dueDate)}{overdue ? <span className="text-amber-600 text-xs"> (overdue)</span> : null}</TableCell>
                        <TableCell className="text-sm">{fmt(i.returnDate)}</TableCell>
                        <TableCell><Badge className={statusColors[i.status]}>{i.status}</Badge>{i.returnCondition && i.returnCondition !== 'good' ? <Badge className="ml-1 bg-amber-50 text-amber-700">{i.returnCondition}</Badge> : null}</TableCell>
                        <TableCell className="text-sm">{i.fine ? i.fine : '—'}</TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </CardContent></Card>
          </>
        )}
      </div>
    </AppLayout>
  );
};

export default MyBooks;
