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
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Loader2, Plus, Trash2, Pencil, BookOpen, BookCopy, History, RotateCcw, AlertTriangle } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { StatCard, StatGrid } from '@/components/common/StatCard';
import { useToast } from '@/hooks/use-toast';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { libraryService, LibraryBook, BookIssue, LibraryStats } from '@/services/libraryService';
import { classesApi } from '@/services/classes';
import { useBranchContext } from '@/contexts/BranchContext';
import StudentPicker from '@/components/operations/StudentPicker';
import StaffPicker from '@/components/operations/StaffPicker';

const emptyBook: Partial<LibraryBook> = {
  title: '', author: '', isbn: '', category: '', publisher: '', edition: '', year: '',
  language: '', shelf: '', totalCopies: 1, price: undefined, notes: '',
};

const statusColors: Record<string, string> = {
  issued: 'bg-blue-50 text-blue-700',
  returned: 'bg-green-50 text-green-700',
  lost: 'bg-red-50 text-red-700',
};
const conditionColors: Record<string, string> = {
  good: 'bg-green-50 text-green-700',
  damaged: 'bg-amber-50 text-amber-700',
  lost: 'bg-red-50 text-red-700',
};

function fmt(d?: string | null) { return d ? new Date(d).toLocaleDateString() : '—'; }
function isOverdue(i: BookIssue) { return i.status === 'issued' && i.dueDate && new Date(i.dueDate) < new Date(); }

export default function Library() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { selectedBranchId } = useBranchContext();

  // ─── Stats ───
  const { data: statsData } = useQuery({
    queryKey: ['library-stats', selectedBranchId],
    queryFn: () => libraryService.getStats(),
  });
  const stats: LibraryStats | undefined = statsData?.data;

  // ─── Books ───
  const [bookSearch, setBookSearch] = useState('');
  const [bookCategory, setBookCategory] = useState('');
  const [bookOpen, setBookOpen] = useState(false);
  const [editBookId, setEditBookId] = useState<string | null>(null);
  const [bookForm, setBookForm] = useState<Partial<LibraryBook>>(emptyBook);

  const { data: booksData, isLoading: booksLoading } = useQuery({
    queryKey: ['library-books', bookSearch, bookCategory, selectedBranchId],
    queryFn: () => libraryService.getBooks({ search: bookSearch || undefined, category: bookCategory || undefined }),
  });
  const books: LibraryBook[] = booksData?.data || [];

  const upsertBook = useMutation({
    mutationFn: (p: Partial<LibraryBook>) => (editBookId ? libraryService.updateBook(editBookId, p) : libraryService.createBook(p)),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['library-books'] }); queryClient.invalidateQueries({ queryKey: ['library-stats'] }); toast({ title: editBookId ? 'Book updated' : 'Book added' }); setBookOpen(false); },
    onError: (e: any) => toast({ title: 'Error', description: e?.response?.data?.message || 'Failed', variant: 'destructive' }),
  });
  const delBook = useMutation({
    mutationFn: (id: string) => libraryService.removeBook(id),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['library-books'] }); queryClient.invalidateQueries({ queryKey: ['library-stats'] }); toast({ title: 'Book deleted' }); },
    onError: (e: any) => toast({ title: 'Error', description: e?.response?.data?.message || 'Failed', variant: 'destructive' }),
  });

  const openCreateBook = () => { setEditBookId(null); setBookForm(emptyBook); setBookOpen(true); };
  const openEditBook = (b: LibraryBook) => { setEditBookId(b._id); setBookForm({ ...b }); setBookOpen(true); };
  const submitBook = () => {
    if (!bookForm.title?.trim()) { toast({ title: 'Title is required', variant: 'destructive' }); return; }
    const payload: any = { ...bookForm };
    if (payload.price === '' || payload.price == null) delete payload.price;
    upsertBook.mutate(payload);
  };

  // ─── Issue dialog ───
  const [issueOpen, setIssueOpen] = useState(false);
  const [issueForm, setIssueForm] = useState<{ bookId: string; borrowerType: 'student' | 'staff'; borrowerId: string; dueDate: string; notes: string }>(
    { bookId: '', borrowerType: 'student', borrowerId: '', dueDate: '', notes: '' }
  );

  const issueMut = useMutation({
    mutationFn: (p: any) => libraryService.issueBook(p),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['library-issues'] });
      queryClient.invalidateQueries({ queryKey: ['library-books'] });
      queryClient.invalidateQueries({ queryKey: ['library-stats'] });
      toast({ title: 'Book issued' }); setIssueOpen(false);
    },
    onError: (e: any) => toast({ title: 'Error', description: e?.response?.data?.message || 'Failed', variant: 'destructive' }),
  });
  const openIssue = (bookId?: string) => {
    const due = new Date(); due.setDate(due.getDate() + 14);
    setIssueForm({ bookId: bookId || '', borrowerType: 'student', borrowerId: '', dueDate: due.toISOString().slice(0, 10), notes: '' });
    setIssueOpen(true);
  };
  const submitIssue = () => {
    if (!issueForm.bookId) { toast({ title: 'Select a book', variant: 'destructive' }); return; }
    if (!issueForm.borrowerId) { toast({ title: 'Select a borrower', variant: 'destructive' }); return; }
    if (!issueForm.dueDate) { toast({ title: 'Due date is required', variant: 'destructive' }); return; }
    issueMut.mutate({ ...issueForm, notes: issueForm.notes || undefined });
  };

  // ─── Return dialog ───
  const [returnTarget, setReturnTarget] = useState<BookIssue | null>(null);
  const [returnForm, setReturnForm] = useState<{ returnCondition: 'good' | 'damaged' | 'lost'; fine: string; notes: string }>(
    { returnCondition: 'good', fine: '', notes: '' }
  );
  const returnMut = useMutation({
    mutationFn: ({ id, p }: { id: string; p: any }) => libraryService.returnBook(id, p),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['library-issues'] });
      queryClient.invalidateQueries({ queryKey: ['library-books'] });
      queryClient.invalidateQueries({ queryKey: ['library-stats'] });
      toast({ title: 'Book returned' }); setReturnTarget(null);
    },
    onError: (e: any) => toast({ title: 'Error', description: e?.response?.data?.message || 'Failed', variant: 'destructive' }),
  });
  const openReturn = (i: BookIssue) => { setReturnForm({ returnCondition: 'good', fine: '', notes: '' }); setReturnTarget(i); };
  const submitReturn = () => {
    if (!returnTarget) return;
    returnMut.mutate({ id: returnTarget._id, p: { returnCondition: returnForm.returnCondition, fine: returnForm.fine === '' ? undefined : Number(returnForm.fine), notes: returnForm.notes || undefined } });
  };

  const delIssue = useMutation({
    mutationFn: (id: string) => libraryService.removeIssue(id),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['library-issues'] }); queryClient.invalidateQueries({ queryKey: ['library-books'] }); queryClient.invalidateQueries({ queryKey: ['library-stats'] }); toast({ title: 'Record deleted' }); },
  });

  // ─── Issues list + filters ───
  const [issueStatus, setIssueStatus] = useState('issued');
  const [issueBorrower, setIssueBorrower] = useState('');
  const [issueClass, setIssueClass] = useState('');
  const [issueSearch, setIssueSearch] = useState('');
  const [issueOverdue, setIssueOverdue] = useState(false);

  const { data: classesData } = useQuery({ queryKey: ['classes-for-library', selectedBranchId], queryFn: () => classesApi.getClasses({ limit: 200 }) });
  const classes: any[] = classesData?.data || [];

  const { data: issuesData, isLoading: issuesLoading } = useQuery({
    queryKey: ['library-issues', issueStatus, issueBorrower, issueClass, issueSearch, issueOverdue, selectedBranchId],
    queryFn: () => libraryService.getIssues({
      status: issueOverdue ? undefined : (issueStatus || undefined),
      borrowerType: issueBorrower || undefined,
      className: issueClass || undefined,
      search: issueSearch || undefined,
      overdue: issueOverdue ? 'true' : undefined,
    }),
  });
  const issues: BookIssue[] = issuesData?.data || [];

  // ─── Book history dialog ───
  const [historyBook, setHistoryBook] = useState<LibraryBook | null>(null);
  const { data: historyData, isLoading: historyLoading } = useQuery({
    queryKey: ['library-book-history', historyBook?._id],
    queryFn: () => libraryService.getBookHistory(historyBook!._id),
    enabled: !!historyBook,
  });
  const history: BookIssue[] = historyData?.data || [];

  const selection = useRowSelection<any>((x: any) => x._id);
  const handleBulkDelete = async () => {
    for (const id of selection.selectedKeys) { await delBook.mutateAsync(id); }
    selection.clear();
  };

  return (
    <AppLayout>
      <div className="font-inter space-y-6">
        <PageHeader title="Library" subtitle="Manage the book catalogue, issue & return, and borrowing history." icon={BookOpen}>
          <Button variant="outline" onClick={() => openIssue()}><BookCopy className="h-4 w-4 mr-1" /> Issue Book</Button>
          <Button onClick={openCreateBook}><Plus className="h-4 w-4 mr-1" /> New Book</Button>
        </PageHeader>

        <StatGrid columns={4}>
          <StatCard label="Titles" value={stats?.titles ?? 0} icon={BookOpen} tone="blue" />
          <StatCard label="Total Copies" value={stats?.totalCopies ?? 0} icon={BookCopy} tone="purple" />
          <StatCard label="Available" value={stats?.availableCopies ?? 0} icon={BookOpen} tone="green" />
          <StatCard label="Issued Now" value={stats?.issuedNow ?? 0} icon={History} tone="indigo" />
          <StatCard label="Overdue" value={stats?.overdue ?? 0} icon={AlertTriangle} tone="orange" />
          <StatCard label="Damaged" value={stats?.damaged ?? 0} icon={AlertTriangle} tone="yellow" />
          <StatCard label="Lost" value={stats?.lost ?? 0} icon={AlertTriangle} tone="red" />
        </StatGrid>

        <Tabs defaultValue="books">
          <TabsList>
            <TabsTrigger value="books">Books</TabsTrigger>
            <TabsTrigger value="issues">Issued / Returns</TabsTrigger>
          </TabsList>

          {/* ─── Books tab ─── */}
          <TabsContent value="books" className="space-y-3">
            <div className="flex flex-wrap gap-2 items-center">
              <Input placeholder="Search by title, author, ISBN…" value={bookSearch} onChange={(e) => setBookSearch(e.target.value)} className="max-w-sm" />
              <Input placeholder="Filter by category" value={bookCategory} onChange={(e) => setBookCategory(e.target.value)} className="max-w-[200px]" />
            </div>
            <Card><CardContent className="p-0">
              {booksLoading ? <div className="flex justify-center py-10"><Loader2 className="h-6 w-6 animate-spin" /></div>
                : books.length === 0 ? <div className="text-center py-10 text-muted-foreground text-sm">No books yet.</div>
                : (
                  <><BulkActionBar count={selection.count} onClear={selection.clear}><Button size="sm" variant="destructive" className="h-7 gap-1" onClick={handleBulkDelete}><Trash2 className="h-3.5 w-3.5" /> Delete</Button></BulkActionBar>
              <Table>
                    <TableHeader><TableRow><TableHead className="w-10"><Checkbox checked={selection.allSelected(books)} onCheckedChange={() => selection.toggleAll(books)} aria-label="Select all" /></TableHead><TableHead>Title</TableHead><TableHead>Author</TableHead><TableHead>Category</TableHead><TableHead>ISBN</TableHead><TableHead>Shelf</TableHead><TableHead className="text-center">Available</TableHead><TableHead className="text-center">Total</TableHead><TableHead className="text-right">Actions</TableHead></TableRow></TableHeader>
                    <TableBody>
                      {books.map((b) => (
                        <TableRow key={b._id}><TableCell className="w-10" onClick={e => e.stopPropagation()}><Checkbox checked={selection.isSelected(b)} onCheckedChange={() => selection.toggle(b)} aria-label="Select row" /></TableCell>
                          <TableCell className="font-medium">{b.title}</TableCell>
                          <TableCell className="text-sm">{b.author || '—'}</TableCell>
                          <TableCell className="text-sm">{b.category || '—'}</TableCell>
                          <TableCell className="font-mono text-xs">{b.isbn || '—'}</TableCell>
                          <TableCell className="text-sm">{b.shelf || '—'}</TableCell>
                          <TableCell className="text-center"><Badge className={b.availableCopies > 0 ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-700'}>{b.availableCopies}</Badge></TableCell>
                          <TableCell className="text-center text-sm">{b.totalCopies}{b.damagedCopies ? <span className="text-amber-600"> · {b.damagedCopies}d</span> : null}{b.lostCopies ? <span className="text-red-600"> · {b.lostCopies}l</span> : null}</TableCell>
                          <TableCell className="text-right space-x-1 whitespace-nowrap">
                            <Button size="icon" variant="ghost" title="Issue" disabled={b.availableCopies <= 0} onClick={() => openIssue(b._id)}><BookCopy className="h-4 w-4" /></Button>
                            <Button size="icon" variant="ghost" title="History" onClick={() => setHistoryBook(b)}><History className="h-4 w-4" /></Button>
                            <Button size="icon" variant="ghost" title="Edit" onClick={() => openEditBook(b)}><Pencil className="h-4 w-4" /></Button>
                            <Button size="icon" variant="ghost" title="Delete" onClick={() => delBook.mutate(b._id)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table></>
                )}
            </CardContent></Card>
          </TabsContent>

          {/* ─── Issues tab ─── */}
          <TabsContent value="issues" className="space-y-3">
            <div className="flex flex-wrap gap-2 items-center">
              <Input placeholder="Search book or borrower…" value={issueSearch} onChange={(e) => setIssueSearch(e.target.value)} className="max-w-xs" />
              <Select value={issueStatus || 'all'} onValueChange={(v) => { setIssueOverdue(false); setIssueStatus(v === 'all' ? '' : v); }}>
                <SelectTrigger className="w-[150px]"><SelectValue placeholder="Status" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All statuses</SelectItem>
                  <SelectItem value="issued">Issued</SelectItem>
                  <SelectItem value="returned">Returned</SelectItem>
                  <SelectItem value="lost">Lost</SelectItem>
                </SelectContent>
              </Select>
              <Select value={issueBorrower || 'all'} onValueChange={(v) => setIssueBorrower(v === 'all' ? '' : v)}>
                <SelectTrigger className="w-[150px]"><SelectValue placeholder="Borrower" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All borrowers</SelectItem>
                  <SelectItem value="student">Students</SelectItem>
                  <SelectItem value="staff">Staff</SelectItem>
                </SelectContent>
              </Select>
              <Select value={issueClass || 'all'} onValueChange={(v) => setIssueClass(v === 'all' ? '' : v)}>
                <SelectTrigger className="w-[160px]"><SelectValue placeholder="Class" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All classes</SelectItem>
                  {classes.map((c) => <SelectItem key={c._id} value={c.name}>{c.name}</SelectItem>)}
                </SelectContent>
              </Select>
              <Badge variant="outline" className={`cursor-pointer ${issueOverdue ? 'ring-1 ring-amber-500 text-amber-700' : ''}`} onClick={() => setIssueOverdue((v) => !v)}>
                <AlertTriangle className="h-3 w-3 mr-1" /> Overdue only
              </Badge>
            </div>
            <Card><CardContent className="p-0">
              {issuesLoading ? <div className="flex justify-center py-10"><Loader2 className="h-6 w-6 animate-spin" /></div>
                : issues.length === 0 ? <div className="text-center py-10 text-muted-foreground text-sm">No records found.</div>
                : (
                  <Table>
                    <TableHeader><TableRow><TableHead>Book</TableHead><TableHead>Borrower</TableHead><TableHead>Class</TableHead><TableHead>Issued</TableHead><TableHead>Due</TableHead><TableHead>Returned</TableHead><TableHead>Status</TableHead><TableHead>Fine</TableHead><TableHead className="text-right">Actions</TableHead></TableRow></TableHeader>
                    <TableBody>
                      {issues.map((i) => (
                        <TableRow key={i._id} className={isOverdue(i) ? 'bg-amber-50/40' : ''}>
                          <TableCell className="font-medium">{i.bookTitle}</TableCell>
                          <TableCell className="text-sm">{i.borrowerName}<span className="text-muted-foreground"> · {i.borrowerType}</span></TableCell>
                          <TableCell className="text-sm">{i.borrowerType === 'student' ? `${i.className || '—'}${i.section ? `-${i.section}` : ''}` : '—'}</TableCell>
                          <TableCell className="text-sm">{fmt(i.issueDate)}</TableCell>
                          <TableCell className="text-sm">{fmt(i.dueDate)}{isOverdue(i) ? <span className="text-amber-600 text-xs"> (overdue)</span> : null}</TableCell>
                          <TableCell className="text-sm">{fmt(i.returnDate)}</TableCell>
                          <TableCell>
                            <Badge className={statusColors[i.status]}>{i.status}</Badge>
                            {i.returnCondition && i.returnCondition !== 'good' ? <Badge className={`ml-1 ${conditionColors[i.returnCondition]}`}>{i.returnCondition}</Badge> : null}
                          </TableCell>
                          <TableCell className="text-sm">{i.fine ? i.fine : '—'}</TableCell>
                          <TableCell className="text-right space-x-1 whitespace-nowrap">
                            {i.status === 'issued' && <Button size="icon" variant="ghost" title="Return" onClick={() => openReturn(i)}><RotateCcw className="h-4 w-4" /></Button>}
                            <Button size="icon" variant="ghost" title="Delete" onClick={() => delIssue.mutate(i._id)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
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

      {/* ─── Book create / edit dialog ─── */}
      <Dialog open={bookOpen} onOpenChange={setBookOpen}>
        <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle className="flex items-center gap-2"><BookOpen className="h-5 w-5" /> {editBookId ? 'Edit Book' : 'New Book'}</DialogTitle></DialogHeader>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1 col-span-2"><Label>Title *</Label><Input value={bookForm.title || ''} onChange={(e) => setBookForm({ ...bookForm, title: e.target.value })} /></div>
            <div className="space-y-1"><Label>Author</Label><Input value={bookForm.author || ''} onChange={(e) => setBookForm({ ...bookForm, author: e.target.value })} /></div>
            <div className="space-y-1"><Label>ISBN</Label><Input value={bookForm.isbn || ''} onChange={(e) => setBookForm({ ...bookForm, isbn: e.target.value })} /></div>
            <div className="space-y-1"><Label>Category</Label><Input value={bookForm.category || ''} onChange={(e) => setBookForm({ ...bookForm, category: e.target.value })} /></div>
            <div className="space-y-1"><Label>Publisher</Label><Input value={bookForm.publisher || ''} onChange={(e) => setBookForm({ ...bookForm, publisher: e.target.value })} /></div>
            <div className="space-y-1"><Label>Edition</Label><Input value={bookForm.edition || ''} onChange={(e) => setBookForm({ ...bookForm, edition: e.target.value })} /></div>
            <div className="space-y-1"><Label>Year</Label><Input value={bookForm.year || ''} onChange={(e) => setBookForm({ ...bookForm, year: e.target.value })} /></div>
            <div className="space-y-1"><Label>Language</Label><Input value={bookForm.language || ''} onChange={(e) => setBookForm({ ...bookForm, language: e.target.value })} /></div>
            <div className="space-y-1"><Label>Shelf / Location</Label><Input value={bookForm.shelf || ''} onChange={(e) => setBookForm({ ...bookForm, shelf: e.target.value })} /></div>
            <div className="space-y-1"><Label>Total Copies</Label><Input type="number" min={0} value={bookForm.totalCopies ?? 1} onChange={(e) => setBookForm({ ...bookForm, totalCopies: Number(e.target.value) })} /></div>
            {editBookId && <div className="space-y-1"><Label>Available Copies</Label><Input type="number" min={0} value={bookForm.availableCopies ?? 0} onChange={(e) => setBookForm({ ...bookForm, availableCopies: Number(e.target.value) })} /></div>}
            <div className="space-y-1"><Label>Price</Label><Input type="number" min={0} value={(bookForm.price as any) ?? ''} onChange={(e) => setBookForm({ ...bookForm, price: e.target.value === '' ? undefined : Number(e.target.value) })} /></div>
            <div className="space-y-1 col-span-2"><Label>Notes</Label><Textarea rows={2} value={bookForm.notes || ''} onChange={(e) => setBookForm({ ...bookForm, notes: e.target.value })} /></div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setBookOpen(false)}>Cancel</Button>
            <Button onClick={submitBook} disabled={upsertBook.isPending}>{upsertBook.isPending && <Loader2 className="h-4 w-4 mr-1 animate-spin" />}Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ─── Issue dialog ─── */}
      <Dialog open={issueOpen} onOpenChange={setIssueOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle className="flex items-center gap-2"><BookCopy className="h-5 w-5" /> Issue Book</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1">
              <Label>Book *</Label>
              <Select value={issueForm.bookId} onValueChange={(v) => setIssueForm({ ...issueForm, bookId: v })}>
                <SelectTrigger><SelectValue placeholder="Select an available book" /></SelectTrigger>
                <SelectContent>
                  {books.filter((b) => b.availableCopies > 0).map((b) => (
                    <SelectItem key={b._id} value={b._id}>{b.title}{b.author ? ` — ${b.author}` : ''} ({b.availableCopies} left)</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label>Borrower Type</Label>
              <Select value={issueForm.borrowerType} onValueChange={(v) => setIssueForm({ ...issueForm, borrowerType: v as any, borrowerId: '' })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="student">Student</SelectItem>
                  <SelectItem value="staff">Staff</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {issueForm.borrowerType === 'student'
              ? <StudentPicker value={issueForm.borrowerId} onChange={(id) => setIssueForm({ ...issueForm, borrowerId: id })} />
              : <StaffPicker value={issueForm.borrowerId} onChange={(id) => setIssueForm({ ...issueForm, borrowerId: id })} />}
            <div className="space-y-1"><Label>Due Date *</Label><Input type="date" value={issueForm.dueDate} onChange={(e) => setIssueForm({ ...issueForm, dueDate: e.target.value })} /></div>
            <div className="space-y-1"><Label>Notes</Label><Textarea rows={2} value={issueForm.notes} onChange={(e) => setIssueForm({ ...issueForm, notes: e.target.value })} /></div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIssueOpen(false)}>Cancel</Button>
            <Button onClick={submitIssue} disabled={issueMut.isPending}>{issueMut.isPending && <Loader2 className="h-4 w-4 mr-1 animate-spin" />}Issue</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ─── Return dialog ─── */}
      <Dialog open={!!returnTarget} onOpenChange={(v) => { if (!v) setReturnTarget(null); }}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle className="flex items-center gap-2"><RotateCcw className="h-5 w-5" /> Return Book</DialogTitle></DialogHeader>
          {returnTarget && (
            <div className="space-y-3">
              <div className="rounded-md border p-3 text-sm">
                <div className="font-medium">{returnTarget.bookTitle}</div>
                <div className="text-muted-foreground">{returnTarget.borrowerName} · {returnTarget.borrowerType} · due {fmt(returnTarget.dueDate)}</div>
              </div>
              <div className="space-y-1">
                <Label>Condition on Return</Label>
                <Select value={returnForm.returnCondition} onValueChange={(v) => setReturnForm({ ...returnForm, returnCondition: v as any })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="good">Good (back in stock)</SelectItem>
                    <SelectItem value="damaged">Damaged</SelectItem>
                    <SelectItem value="lost">Lost (not returned)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1"><Label>Fine (if any)</Label><Input type="number" min={0} value={returnForm.fine} onChange={(e) => setReturnForm({ ...returnForm, fine: e.target.value })} /></div>
              <div className="space-y-1"><Label>Notes</Label><Textarea rows={2} value={returnForm.notes} onChange={(e) => setReturnForm({ ...returnForm, notes: e.target.value })} /></div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setReturnTarget(null)}>Cancel</Button>
            <Button onClick={submitReturn} disabled={returnMut.isPending}>{returnMut.isPending && <Loader2 className="h-4 w-4 mr-1 animate-spin" />}Confirm Return</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ─── Book history dialog ─── */}
      <Dialog open={!!historyBook} onOpenChange={(v) => { if (!v) setHistoryBook(null); }}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
          <DialogHeader><DialogTitle className="flex items-center gap-2"><History className="h-5 w-5" /> History — {historyBook?.title}</DialogTitle></DialogHeader>
          {historyLoading ? <div className="flex justify-center py-8"><Loader2 className="h-6 w-6 animate-spin" /></div>
            : history.length === 0 ? <div className="text-center py-8 text-muted-foreground text-sm">No borrowing history yet.</div>
            : (
              <Table>
                <TableHeader><TableRow><TableHead>Borrower</TableHead><TableHead>Issued</TableHead><TableHead>Due</TableHead><TableHead>Returned</TableHead><TableHead>Status</TableHead></TableRow></TableHeader>
                <TableBody>
                  {history.map((h) => (
                    <TableRow key={h._id}>
                      <TableCell className="text-sm">{h.borrowerName}<span className="text-muted-foreground"> · {h.borrowerType}</span></TableCell>
                      <TableCell className="text-sm">{fmt(h.issueDate)}</TableCell>
                      <TableCell className="text-sm">{fmt(h.dueDate)}</TableCell>
                      <TableCell className="text-sm">{fmt(h.returnDate)}</TableCell>
                      <TableCell><Badge className={statusColors[h.status]}>{h.status}</Badge>{h.returnCondition && h.returnCondition !== 'good' ? <Badge className={`ml-1 ${conditionColors[h.returnCondition]}`}>{h.returnCondition}</Badge> : null}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
        </DialogContent>
      </Dialog>
    </AppLayout>
  );
}
