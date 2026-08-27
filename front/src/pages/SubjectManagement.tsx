import { useState, useEffect } from 'react';
import { AppLayout } from '@/components/layout/AppLayout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { DataTable } from '@/components/ui/data-table';
import { BulkActionBar } from '@/components/ui/bulk-action-bar';
import { useRowSelection } from '@/hooks/useRowSelection';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Plus, Pencil, Trash2, BookOpen } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { useToast } from '@/hooks/use-toast';
import { subjectApi, Subject } from '@/services/subjectService';
import { classesApi, Class } from '@/services/classes';
import { formatters } from '@/utils/exportUtils';
import { pageConfigurations } from '@/utils/pageTemplates';
import { useConfirmation } from '@/hooks/useConfirmation';

const SubjectManagement = () => {
  const { toast } = useToast();
  const { confirm, ConfirmationComponent } = useConfirmation();
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [classes, setClasses] = useState<Class[]>([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [filterValues, setFilterValues] = useState<any>({});
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Subject | null>(null);

  const [formData, setFormData] = useState({
    name: '',
    code: '',
    classIds: [] as string[],
    maxMark: 100,
    passMark: 33,
    isOptional: false,
    status: 'active' as 'active' | 'inactive'
  });

  useEffect(() => { loadClasses(); loadSubjects(); }, []);

  const loadClasses = async () => {
    try {
      const res = await classesApi.getClasses({ limit: 100, status: 'active' });
      setClasses(res.data || []);
    } catch { /* ignore */ }
  };

  const loadSubjects = async () => {
    setLoading(true);
    try {
      const res = await subjectApi.getAll({ limit: 100, search });
      setSubjects(res.data || []);
    } catch {
      toast({ title: 'Error', description: 'Something went wrong while loading subjects. Please try again.', variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(loadSubjects, 300);
    return () => clearTimeout(timer);
  }, [search]);

  const openCreate = () => {
    setEditing(null);
    setFormData({ name: '', code: '', classIds: [], maxMark: 100, passMark: 33, isOptional: false, status: 'active' });
    setDialogOpen(true);
  };

  const openEdit = (s: Subject) => {
    setEditing(s);
    setFormData({
      name: s.name,
      code: s.code,
      classIds: s.classIds || [],
      maxMark: s.maxMark,
      passMark: s.passMark,
      isOptional: s.isOptional,
      status: s.status
    });
    setDialogOpen(true);
  };

  const toggleClass = (classId: string) => {
    setFormData(prev => ({
      ...prev,
      classIds: prev.classIds.includes(classId)
        ? prev.classIds.filter(id => id !== classId)
        : [...prev.classIds, classId]
    }));
  };

  const handleSave = async () => {
    if (!formData.name || !formData.code) {
      toast({ title: 'Validation', description: 'Name and code are required', variant: 'destructive' });
      return;
    }
    try {
      if (editing) {
        await subjectApi.update(editing._id, formData);
        toast({ title: 'Success', description: 'Subject updated' });
      } else {
        await subjectApi.create(formData);
        toast({ title: 'Success', description: 'Subject created' });
      }
      setDialogOpen(false);
      loadSubjects();
    } catch (err: any) {
      toast({ title: 'Error', description: err.response?.data?.message || 'Something went wrong while saving. Please try again', variant: 'destructive' });
    }
  };

  const handleDelete = (s: Subject) => {
    confirm(
      {
        title: 'Delete Subject',
        description: `Are you sure you want to delete "${s.name}"? This action cannot be undone.`,
        confirmText: 'Delete',
        variant: 'destructive',
      },
      async () => {
        try {
          await subjectApi.delete(s._id);
          toast({ title: 'Deleted', description: 'Subject deleted' });
          loadSubjects();
        } catch {
          toast({ title: 'Error', description: 'Something went wrong while deleting. Please try again.', variant: 'destructive' });
        }
      }
    );
  };

  const selection = useRowSelection<any>((x: any) => x._id);
  const handleBulkDelete = () => {
    confirm(
      { title: 'Delete Selected', description: `Delete ${selection.count} selected subject(s)? This action cannot be undone.`, confirmText: 'Delete', variant: 'destructive' },
      async () => {
        for (const id of selection.selectedKeys) { await subjectApi.delete(id); }
        loadSubjects();
        selection.clear();
      }
    );
  };

  const getClassNames = (classIds: string[]) => {
    if (!classIds?.length) return 'All';
    return classIds.map(id => classes.find(c => c._id === id)?.name).filter(Boolean).join(', ') || '-';
  };

  const filteredSubjects = subjects.filter(s => {
    const matchSearch = !search || s.name.toLowerCase().includes(search.toLowerCase()) || s.code.toLowerCase().includes(search.toLowerCase());
    const matchStatus = !filterValues.status || s.status === filterValues.status;
    const matchClass = !filterValues.classId || (s.classIds && s.classIds.includes(filterValues.classId));
    return matchSearch && matchStatus && matchClass;
  });

  const totalItems = filteredSubjects.length;
  const totalPages = Math.ceil(totalItems / itemsPerPage);
  const paginatedSubjects = filteredSubjects.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

  const config = pageConfigurations.subjects;
  const dynamicFilters = config.filters.map((f: any) => {
    if (f.key === 'classId' && classes.length > 0) {
      return { ...f, options: classes.map(c => ({ label: c.name, value: c._id })) };
    }
    return f;
  });

  const handleFilterChange = (values: any) => { setFilterValues(values); setCurrentPage(1); };
  const handleFilterReset = () => { setFilterValues({}); setCurrentPage(1); };

  return (
    <AppLayout>
      <div className="min-w-0 space-y-4 md:space-y-6">
        <PageHeader title="Subjects" subtitle="Manage subjects and class assignments" icon={BookOpen}>
          <Button onClick={openCreate} className="gap-2">
            <Plus className="w-4 h-4" />
            Add Subject
          </Button>
        </PageHeader>

        <div className="min-w-0">
        <DataTable
          searchPlaceholder="Search subjects..."
          searchValue={search}
          onSearchChange={(v) => { setSearch(v); setCurrentPage(1); }}
          filters={dynamicFilters}
          filterValues={filterValues}
          onFilterChange={handleFilterChange}
          onFilterReset={handleFilterReset}
          exportConfig={{
            filename: 'subjects',
            columns: config.exportColumns.map(col => ({
              ...col,
              formatter: col.formatter ? formatters[col.formatter] : undefined
            }))
          }}
          pagination={{
            currentPage,
            totalPages,
            totalItems,
            itemsPerPage,
            onPageChange: setCurrentPage,
            onItemsPerPageChange: (v) => { setItemsPerPage(v); setCurrentPage(1); }
          }}
          data={paginatedSubjects}
          isLoading={loading}
          emptyState={{
            icon: <BookOpen className="w-12 h-12 text-muted-foreground mx-auto mb-4" />,
            message: "No subjects found"
          }}
        >
          <BulkActionBar count={selection.count} onClear={selection.clear}><Button size="sm" variant="destructive" className="h-7 gap-1" onClick={handleBulkDelete}><Trash2 className="h-3.5 w-3.5" /> Delete</Button></BulkActionBar>

          <div className="md:hidden space-y-3">
            {paginatedSubjects.length > 0 && (
              <div className="flex items-center gap-2 px-0.5">
                <Checkbox
                  checked={selection.allSelected(paginatedSubjects)}
                  onCheckedChange={() => selection.toggleAll(paginatedSubjects)}
                  aria-label="Select all"
                />
                <span className="text-sm text-muted-foreground">Select all</span>
              </div>
            )}
            {paginatedSubjects.map((s) => (
              <div
                key={s._id}
                className="min-w-0 rounded-lg border bg-background p-3 space-y-2.5"
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <div className="pt-0.5 shrink-0">
                    <Checkbox
                      checked={selection.isSelected(s)}
                      onCheckedChange={() => selection.toggle(s)}
                      aria-label={`Select ${s.name}`}
                    />
                  </div>
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <p className="font-semibold text-[15px] leading-snug break-words">{s.name}</p>
                    <p className="text-sm text-muted-foreground break-words font-mono">
                      Code: {s.code}
                    </p>
                    <p className="text-sm text-muted-foreground break-words">
                      Classes: {getClassNames(s.classIds)}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      Max Mark: {s.maxMark} · Pass Mark: {s.passMark}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      Optional: {s.isOptional ? 'Yes' : 'No'}
                    </p>
                    <div className="pt-0.5 flex items-center gap-1.5">
                      <span className="text-sm text-muted-foreground">Status:</span>
                      <Badge variant={s.status === 'active' ? 'default' : 'secondary'}>{s.status}</Badge>
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-10 w-10 p-0 shrink-0"
                    onClick={() => openEdit(s)}
                    aria-label={`Edit ${s.name}`}
                  >
                    <Pencil className="w-4 h-4" />
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-10 w-10 p-0 shrink-0"
                    onClick={() => handleDelete(s)}
                    aria-label={`Delete ${s.name}`}
                  >
                    <Trash2 className="w-4 h-4 text-destructive" />
                  </Button>
                </div>
              </div>
            ))}
          </div>

          <div className="hidden md:block min-w-0 overflow-x-auto">
            <table className="w-full border-collapse">
              <thead>
                <tr className="border-b bg-muted/50">
                  <th className="w-10 p-3"><Checkbox checked={selection.allSelected(paginatedSubjects)} onCheckedChange={() => selection.toggleAll(paginatedSubjects)} aria-label="Select all" /></th>
                  <th className="text-left p-3 font-semibold">#</th>
                  <th className="text-left p-3 font-semibold">Code</th>
                  <th className="text-left p-3 font-semibold">Name</th>
                  <th className="text-left p-3 font-semibold">Classes</th>
                  <th className="text-left p-3 font-semibold">Max Mark</th>
                  <th className="text-left p-3 font-semibold">Pass Mark</th>
                  <th className="text-left p-3 font-semibold">Optional</th>
                  <th className="text-left p-3 font-semibold">Status</th>
                  <th className="text-right p-3 font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody>
                {paginatedSubjects.map((s, i) => (
                  <tr key={s._id} className="border-b hover:bg-muted/30">
                    <td className="w-10 p-3" onClick={e => e.stopPropagation()}><Checkbox checked={selection.isSelected(s)} onCheckedChange={() => selection.toggle(s)} aria-label="Select row" /></td>
                    <td className="p-3">{(currentPage - 1) * itemsPerPage + i + 1}</td>
                    <td className="p-3 font-mono">{s.code}</td>
                    <td className="p-3 font-medium">{s.name}</td>
                    <td className="p-3 max-w-[200px] truncate">{getClassNames(s.classIds)}</td>
                    <td className="p-3">{s.maxMark}</td>
                    <td className="p-3">{s.passMark}</td>
                    <td className="p-3">{s.isOptional ? <Badge variant="outline">Optional</Badge> : '-'}</td>
                    <td className="p-3">
                      <Badge variant={s.status === 'active' ? 'default' : 'secondary'}>{s.status}</Badge>
                    </td>
                    <td className="p-3 text-right space-x-2">
                      <Button variant="ghost" size="icon" onClick={() => openEdit(s)}><Pencil className="w-4 h-4" /></Button>
                      <Button variant="ghost" size="icon" onClick={() => handleDelete(s)}><Trash2 className="w-4 h-4 text-destructive" /></Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </DataTable>
        </div>

        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogContent className="sm:max-w-[600px]">
            <DialogHeader>
              <DialogTitle>{editing ? 'Edit Subject' : 'Add Subject'}</DialogTitle>
            </DialogHeader>
            <div className="space-y-4 min-w-0">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="min-w-0">
                  <Label>Subject Name *</Label>
                  <Input value={formData.name} onChange={e => setFormData(p => ({ ...p, name: e.target.value }))} placeholder="e.g. Mathematics" />
                </div>
                <div className="min-w-0">
                  <Label>Subject Code *</Label>
                  <Input value={formData.code} onChange={e => setFormData(p => ({ ...p, code: e.target.value.toUpperCase() }))} placeholder="e.g. MATH" />
                </div>
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="min-w-0">
                  <Label>Max Mark</Label>
                  <Input type="number" value={formData.maxMark} onChange={e => setFormData(p => ({ ...p, maxMark: Number(e.target.value) }))} />
                </div>
                <div className="min-w-0">
                  <Label>Pass Mark</Label>
                  <Input type="number" value={formData.passMark} onChange={e => setFormData(p => ({ ...p, passMark: Number(e.target.value) }))} />
                </div>
              </div>
              <div className="flex items-center space-x-2">
                <Checkbox checked={formData.isOptional} onCheckedChange={(checked) => setFormData(p => ({ ...p, isOptional: !!checked }))} />
                <Label>Optional Subject</Label>
              </div>
              <div className="min-w-0">
                <Label>Applicable Classes</Label>
                <div className="grid grid-cols-2 gap-2 mt-2 max-h-48 overflow-y-auto border rounded-md p-3 sm:grid-cols-4">
                  {classes.map(cls => (
                    <div key={cls._id} className="flex min-w-0 items-center space-x-2">
                      <Checkbox checked={formData.classIds.includes(cls._id)} onCheckedChange={() => toggleClass(cls._id)} />
                      <Label className="text-sm font-normal break-words">{cls.name}</Label>
                    </div>
                  ))}
                </div>
                <p className="text-xs text-muted-foreground mt-1">Leave empty to apply to all classes</p>
              </div>
              <div>
                <Label>Status</Label>
                <Select value={formData.status} onValueChange={v => setFormData(p => ({ ...p, status: v as 'active' | 'inactive' }))}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="active">Active</SelectItem>
                    <SelectItem value="inactive">Inactive</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setDialogOpen(false)}>Cancel</Button>
              <Button onClick={handleSave}>{editing ? 'Update' : 'Create'}</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
      <ConfirmationComponent />
    </AppLayout>
  );
};

export default SubjectManagement;
