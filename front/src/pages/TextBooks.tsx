import { useState, useEffect } from 'react';
import { AppLayout } from '@/components/layout/AppLayout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { DataTable } from '@/components/ui/data-table';
import { useConfirmation } from '@/hooks/useConfirmation';
import { Plus, Search, BookOpen, Edit, Trash2, Loader2 } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useTextbooks, useCreateTextbook, useUpdateTextbook, useDeleteTextbook, useTextbookStats } from '@/hooks/useTextbooks';
import { textbookService } from '@/services/textbookService';
import { useClasses } from '@/hooks/useClasses';
import { useBranches } from '@/hooks/useBranches';
import { useDivisionsByClass } from '@/hooks/useDivisions';
import { useSubjects } from '@/hooks/useSubjects';
import { useAcademicYears } from '@/hooks/useAcademicYears';
import { useAuth } from '@/contexts/AuthContext';
import { formatters } from '@/utils/exportUtils';
import { pageConfigurations } from '@/utils/pageTemplates';

const TextBooks = () => {
  const [searchTerm, setSearchTerm] = useState('');
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingBook, setEditingBook] = useState<any>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);
  const [filterValues, setFilterValues] = useState({});
  const { toast } = useToast();
  const { confirm, ConfirmationComponent } = useConfirmation();
  const [bookCodeLoading, setBookCodeLoading] = useState(false);
  const { user } = useAuth();
  const isAdmin = user?.role === 'platform_admin' || user?.role === 'org_admin';

  // formData must be declared before cascading hooks that depend on it
  const [formData, setFormData] = useState({
    bookCode: '',
    title: '',
    subject: '',
    class: '',
    divisionId: '',
    branchId: '',
    publisher: '',
    price: '',
    quantity: '',
    academicYear: new Date().getFullYear().toString(),
  });

  // API hooks - only pass basic parameters
  const { data: textbooksResponse, isLoading, error } = useTextbooks({
    page: currentPage,
    limit: itemsPerPage,
    search: searchTerm,
  });

  const { data: branchesResponse } = useBranches(isAdmin);
  const branches = branchesResponse?.data || [];

  const { data: classesResponse } = useClasses({
    limit: 100,
    ...(formData.branchId ? { branchId: formData.branchId } : {}),
  });
  const { data: statsResponse } = useTextbookStats();
  const createTextbookMutation = useCreateTextbook();
  const updateTextbookMutation = useUpdateTextbook();
  const deleteTextbookMutation = useDeleteTextbook();

  // Cascading hooks driven by form state
  const { data: divisionsResponse } = useDivisionsByClass(formData.class || '');
  const divisions = divisionsResponse?.data || [];

  const { data: subjectsResponse } = useSubjects(formData.class ? { classId: formData.class } : undefined);
  const subjects = subjectsResponse?.data || [];

  const { data: academicYearsResponse } = useAcademicYears(
    formData.branchId ? { branchId: formData.branchId } : undefined
  );
  const academicYears = academicYearsResponse?.data || [];

  // Get active classes
  const activeClasses = classesResponse?.data?.filter(c => c.status === 'active') || [];
  const textbooks = (textbooksResponse?.data || []) as any[];
  const pagination = textbooksResponse?.pagination;
  const stats = (statsResponse?.data || {
    totalBooks: 0,
    totalTitles: 0,
    availableBooks: 0,
    issuedBooks: 0
  }) as { totalBooks: number; totalTitles: number; availableBooks: number; issuedBooks: number };

  // Get configuration from templates with dynamic class options
  const config = {
    ...pageConfigurations.textbooks,
    filters: pageConfigurations.textbooks.filters.map(filter => 
      filter.key === 'class' 
        ? { ...filter, options: activeClasses.filter(cls => cls._id && cls.name).map(cls => ({ value: cls._id, label: `${cls.name} (${cls.academicYear})` })) }
        : filter
    )
  };

  // Filter handlers
  const handleFilterChange = (values: any) => {
    setFilterValues(values);
    setCurrentPage(1);
  };

  const handleFilterReset = () => {
    setFilterValues({});
    setCurrentPage(1);
  };

  const handleItemsPerPageChange = (newItemsPerPage: number) => {
    setItemsPerPage(newItemsPerPage);
    setCurrentPage(1);
  };

  const resetForm = () => {
    setFormData({
      bookCode: '',
      title: '',
      subject: '',
      class: '',
      divisionId: '',
      branchId: '',
      publisher: '',
      price: '',
      quantity: '',
      academicYear: new Date().getFullYear().toString(),
    });
    setEditingBook(null);
  };

  // Auto-generate book code when dialog opens for new book
  useEffect(() => {
    if (!isDialogOpen || editingBook) return;
    setBookCodeLoading(true);
    textbookService.getNextBookCode()
      .then(bookCode => setFormData(prev => ({ ...prev, bookCode })))
      .catch(() => {})
      .finally(() => setBookCodeLoading(false));
  }, [isDialogOpen]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!editingBook && !formData.bookCode) {
      toast({
        title: 'Missing Book Code',
        description: 'Book code could not be generated. Please try again.',
        variant: 'destructive',
      });
      return;
    }
    
    try {
      const bookData: any = {
        bookCode: formData.bookCode,
        title: formData.title,
        subject: formData.subject,
        class: formData.class,
        publisher: formData.publisher,
        price: Number(formData.price),
        quantity: Number(formData.quantity),
        academicYear: formData.academicYear,
      };
      if (formData.divisionId) bookData.divisionId = formData.divisionId;
      if (formData.branchId) bookData.branchId = formData.branchId;

      if (editingBook) {
        await updateTextbookMutation.mutateAsync({
          id: editingBook._id,
          data: bookData,
        });
      } else {
        await createTextbookMutation.mutateAsync(bookData);
      }
      
      setIsDialogOpen(false);
      resetForm();
    } catch (error) {
      // Error handling is done in the mutation hooks
    }
  };

  const handleEdit = (book: any) => {
    setEditingBook(book);
    
    setFormData({
      bookCode: book.bookCode,
      title: book.title,
      subject: book.subject,
      class: book.classId || book.class?._id || '',
      divisionId: book.divisionId || '',
      branchId: book.branchId?.toString() || '',
      publisher: book.publisher,
      price: book.price.toString(),
      quantity: book.quantity.toString(),
      academicYear: book.academicYear,
    });
    setIsDialogOpen(true);
  };

  const handleDelete = (id: string, bookTitle: string) => {
    confirm(
      {
        title: 'Delete Text Book',
        description: `Are you sure you want to delete "${bookTitle}"? This action cannot be undone.`,
        confirmText: 'Delete',
        variant: 'destructive'
      },
      async () => {
        try {
          await deleteTextbookMutation.mutateAsync(id);
        } catch (error) {
          // Error handling is done in the mutation hook
        }
      }
    );
  };



  return (
    <AppLayout>
      <div className="space-y-6">
        <div className="flex justify-between items-center">
          <div>
            <h1 className="text-3xl font-bold">Text Book Inventory</h1>
            <p className="text-muted-foreground mt-1">Manage text book inventory and issuance</p>
          </div>
          <Dialog open={isDialogOpen} onOpenChange={(open) => {
            setIsDialogOpen(open);
            if (!open) resetForm();
          }}>
            <DialogTrigger asChild>
              <Button className="gap-2">
                <Plus className="w-4 h-4" />
                Add Book
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>{editingBook ? 'Edit Text Book' : 'Add New Text Book'}</DialogTitle>
              </DialogHeader>
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="bookCode">Book Code *</Label>
                    <div className="relative">
                      <Input
                        id="bookCode"
                        value={formData.bookCode}
                        readOnly
                        placeholder={!editingBook ? 'Auto-generated' : ''}
                        className="bg-muted cursor-not-allowed"
                        required
                      />
                      {bookCodeLoading && (
                        <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 animate-spin text-muted-foreground" />
                      )}
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="class">Class *</Label>
                    <Select
                      value={formData.class}
                      onValueChange={(value) => setFormData({ ...formData, class: value, divisionId: '', subject: '' })}
                      required
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Select a class" />
                      </SelectTrigger>
                      <SelectContent>
                        {activeClasses.map(classItem => (
                          <SelectItem key={classItem._id} value={classItem._id}>
                            {classItem.name} ({classItem.academicYear})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                {/* Branch (admins only) + Division row */}
                <div className="grid grid-cols-2 gap-4">
                  {isAdmin && (
                    <div className="space-y-2">
                      <Label>Branch</Label>
                      <Select
                        value={formData.branchId || 'auto'}
                        onValueChange={(value) => setFormData({ ...formData, branchId: value === 'auto' ? '' : value, class: '', divisionId: '' })}
                      >
                        <SelectTrigger>
                          <SelectValue placeholder="Auto (from class)" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="auto">Auto (from class)</SelectItem>
                          {branches.map((b: any) => (
                            <SelectItem key={b._id} value={b._id}>{b.name}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  )}
                  <div className="space-y-2">
                    <Label>Division (optional)</Label>
                    <Select
                      value={formData.divisionId || 'none'}
                      onValueChange={(value) => setFormData({ ...formData, divisionId: value === 'none' ? '' : value })}
                      disabled={!formData.class}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder={formData.class ? 'All divisions' : 'Select class first'} />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">All divisions</SelectItem>
                        {divisions.map((d: any) => (
                          <SelectItem key={d._id} value={d._id}>{d.name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="title">Book Title *</Label>
                  <Input
                    id="title"
                    value={formData.title}
                    onChange={e => setFormData({ ...formData, title: e.target.value })}
                    required
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="subject">Subject *</Label>
                    {subjects.length > 0 ? (
                      <Select
                        value={formData.subject || '_free'}
                        onValueChange={(value) => setFormData({ ...formData, subject: value === '_free' ? '' : value })}
                        required
                      >
                        <SelectTrigger>
                          <SelectValue placeholder="Select subject" />
                        </SelectTrigger>
                        <SelectContent>
                          {subjects.map((s: any) => (
                            <SelectItem key={s._id} value={s.name}>{s.name}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    ) : (
                      <Input
                        id="subject"
                        value={formData.subject}
                        onChange={e => setFormData({ ...formData, subject: e.target.value })}
                        placeholder={formData.class ? 'Enter subject' : 'Select class first'}
                        required
                      />
                    )}
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="publisher">Publisher *</Label>
                    <Input
                      id="publisher"
                      value={formData.publisher}
                      onChange={e => setFormData({ ...formData, publisher: e.target.value })}
                      required
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="price">Price *</Label>
                    <Input
                      id="price"
                      type="number"
                      value={formData.price}
                      onChange={e => setFormData({ ...formData, price: e.target.value })}
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="quantity">Quantity *</Label>
                    <Input
                      id="quantity"
                      type="number"
                      value={formData.quantity}
                      onChange={e => setFormData({ ...formData, quantity: e.target.value })}
                      required
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="academicYear">Academic Year *</Label>
                  {academicYears.length > 0 ? (
                    <Select
                      value={formData.academicYear}
                      onValueChange={(value) => setFormData({ ...formData, academicYear: value })}
                      required
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Select academic year" />
                      </SelectTrigger>
                      <SelectContent>
                        {academicYears.map((y: any) => (
                          <SelectItem key={y._id} value={y.name}>{y.name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  ) : (
                    <Input
                      id="academicYear"
                      value={formData.academicYear}
                      onChange={e => setFormData({ ...formData, academicYear: e.target.value })}
                      required
                    />
                  )}
                </div>

                <div className="flex justify-end gap-2">
                  <Button type="button" variant="outline" onClick={() => setIsDialogOpen(false)}>
                    Cancel
                  </Button>
                  <Button type="submit" disabled={createTextbookMutation.isPending || updateTextbookMutation.isPending}>
                    {(createTextbookMutation.isPending || updateTextbookMutation.isPending) && (
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    )}
                    {editingBook ? 'Update' : 'Add'} Book
                  </Button>
                </div>
              </form>
            </DialogContent>
          </Dialog>
        </div>

        <div className="grid gap-6 md:grid-cols-3">
          <Card>
            <CardHeader className="pb-2">
              <p className="text-sm font-medium text-muted-foreground">Total Books</p>
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold">{stats.totalBooks}</div>
              <p className="text-xs text-muted-foreground mt-2">{stats.totalTitles} titles</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <p className="text-sm font-medium text-muted-foreground">Available</p>
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold text-secondary">{stats.availableBooks}</div>
              <p className="text-xs text-muted-foreground mt-2">in stock</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <p className="text-sm font-medium text-muted-foreground">Issued</p>
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold text-orange-600">{stats.issuedBooks}</div>
              <p className="text-xs text-muted-foreground mt-2">to students</p>
            </CardContent>
          </Card>
        </div>

        <DataTable
          searchPlaceholder="Search by title, book code, subject, or class..."
          searchValue={searchTerm}
          onSearchChange={setSearchTerm}
          filters={config.filters}
          filterValues={filterValues}
          onFilterChange={handleFilterChange}
          onFilterReset={handleFilterReset}
          exportConfig={{
            filename: 'textbooks',
            columns: config.exportColumns.map(col => ({
              ...col,
              formatter: col.formatter ? formatters[col.formatter] : undefined
            }))
          }}
          pagination={{
            currentPage,
            totalPages: pagination?.pages || 1,
            totalItems: pagination?.total || 0,
            itemsPerPage,
            onPageChange: setCurrentPage,
            onItemsPerPageChange: handleItemsPerPageChange
          }}
          data={textbooks}
          isLoading={isLoading}
          error={error}
          emptyState={{
            icon: <BookOpen className="w-12 h-12 text-muted-foreground mx-auto mb-4" />,
            message: "No text books found"
          }}
        >
          <div className="grid gap-4">
            {textbooks.map(book => (
              <Card key={book._id}>
                <CardContent className="p-4">
                  <div className="flex justify-between items-start">
                    <div className="space-y-2">
                      <div className="flex items-center gap-3">
                        <h3 className="font-semibold text-lg">{book.title}</h3>
                        <span className="text-sm text-muted-foreground">
                          {book.bookCode}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 md:grid-cols-5 gap-4 text-sm">
                        <div>
                          <span className="text-muted-foreground">Class:</span>
                          <span className="ml-2 font-medium">{book.class?.name}</span>
                        </div>
                        <div>
                          <span className="text-muted-foreground">Subject:</span>
                          <span className="ml-2 font-medium">{book.subject}</span>
                        </div>
                        <div>
                          <span className="text-muted-foreground">Publisher:</span>
                          <span className="ml-2 font-medium">{book.publisher}</span>
                        </div>
                        <div>
                          <span className="text-muted-foreground">Price:</span>
                          <span className="ml-2 font-medium">BHD {book.price.toFixed(3)}</span>
                        </div>
                        <div>
                          <span className="text-muted-foreground">Stock:</span>
                          <span className="ml-2 font-medium">
                            {book.available}/{book.quantity}
                          </span>
                        </div>
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <Button size="sm" variant="outline" onClick={() => handleEdit(book)}>
                        <Edit className="w-4 h-4" />
                      </Button>
                      <Button 
                        size="sm" 
                        variant="outline" 
                        onClick={() => handleDelete(book._id, book.title)}
                        disabled={deleteTextbookMutation.isPending}
                      >
                        {deleteTextbookMutation.isPending ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <Trash2 className="w-4 h-4" />
                        )}
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </DataTable>
      </div>
      <ConfirmationComponent />
    </AppLayout>
  );
};

export default TextBooks;
