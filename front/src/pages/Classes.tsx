import { useState } from 'react';
import { AppLayout } from '@/components/layout/AppLayout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogTrigger } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { DataTable } from '@/components/ui/data-table';
import { Checkbox } from '@/components/ui/checkbox';
import { BulkActionBar } from '@/components/ui/bulk-action-bar';
import { useRowSelection } from '@/hooks/useRowSelection';
import { useConfirmation } from '@/hooks/useConfirmation';
import { Plus, Search, Edit, Trash2, GraduationCap, Loader2, AlertCircle } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/contexts/AuthContext';
import { useClasses, useCreateClass, useUpdateClass, useDeleteClass } from '@/hooks/useClasses';
import { useBranches } from '@/hooks/useBranches';
import { useAcademicYears } from '@/hooks/useAcademicYears';
import { userHasModulePermission } from '@/utils/accessControl';
import { formatters } from '@/utils/exportUtils';
import { pageConfigurations } from '@/utils/pageTemplates';

const Classes = () => {
  const [searchTerm, setSearchTerm] = useState('');
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingClass, setEditingClass] = useState<any>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);
  const [selectedBranchId, setSelectedBranchId] = useState('all');
  const [viewingClass, setViewingClass] = useState<any>(null);
  const { toast } = useToast();
  const { user } = useAuth();
  const { confirm, ConfirmationComponent } = useConfirmation();

  const [formData, setFormData] = useState({
    name: '',
    academicYear: '',
    status: 'active' as 'active' | 'inactive',
    branchId: '' as string,
  });

  const { data: branchesResponse } = useBranches((user?.role === 'platform_admin' || user?.role === 'org_admin'));
  const branches = branchesResponse?.data || [];

  // Determine which branch to load academic years for in the form
  const isOrgOrPlatformAdmin = user?.role === 'platform_admin' || user?.role === 'org_admin';
  const academicYearBranchId = isOrgOrPlatformAdmin ? formData.branchId : user?.branchId;
  // Pass empty branchId to disable the query when no branch is selected for org/platform admins
  const { data: academicYearsResponse } = useAcademicYears(
    { branchId: academicYearBranchId || '', status: 'active' }
  );
  const academicYears = academicYearsResponse?.data || [];
  const getBranchName = (branchId: string) => {
    const branch = branches.find((b: any) => (b.id || b._id) === branchId);
    return branch ? branch.name : '';
  };
  
  // Check if user has classes read permission (admins bypass)
  const hasClassesReadPermission = userHasModulePermission(user, 'classes', 'read');

  // Check if user has classes create permission (admins bypass)
  const hasClassesCreatePermission = userHasModulePermission(user, 'classes', 'create');
  const hasClassesUpdatePermission = userHasModulePermission(user, 'classes', 'update');
  const hasClassesDeletePermission = userHasModulePermission(user, 'classes', 'delete');
  const showBranchUi = user?.role !== 'teacher';
  const showClassActions = hasClassesUpdatePermission || hasClassesDeletePermission;

  // API hooks
  const { data: classesResponse, isLoading, error } = useClasses({
    page: currentPage,
    limit: itemsPerPage,
    search: searchTerm,
    branchId: selectedBranchId !== 'all' ? selectedBranchId : undefined,
  });



  const createClassMutation = useCreateClass();
  const updateClassMutation = useUpdateClass();
  const deleteClassMutation = useDeleteClass();
  const selection = useRowSelection<any>((c: any) => c._id);
  const handleBulkDelete = () => {
    confirm(
      { title: 'Delete Selected', description: `Delete ${selection.count} selected class(es)? This action cannot be undone.`, confirmText: 'Delete', variant: 'destructive' },
      async () => {
        for (const id of selection.selectedKeys) { await deleteClassMutation.mutateAsync(id); }
        selection.clear();
      }
    );
  };



  const resetForm = () => {
    setFormData({
      name: '',
      academicYear: '',
      status: 'active',
      branchId: '',
    });
    setEditingClass(null);
  };

  // Get configuration from templates
  const config = pageConfigurations.classes;
  const classes = classesResponse?.data || [];
  const pagination = classesResponse?.pagination;

  const handleItemsPerPageChange = (newItemsPerPage: number) => {
    setItemsPerPage(newItemsPerPage);
    setCurrentPage(1);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    // Validate branchId for super admin when creating
    if ((user?.role === 'platform_admin' || user?.role === 'org_admin') && !editingClass && !formData.branchId) {
      toast({
        title: 'Error',
        description: 'Please select a branch',
        variant: 'destructive',
      });
      return;
    }

    // Validate academic year
    if (!formData.academicYear) {
      toast({
        title: 'Error',
        description: 'Please select an academic year',
        variant: 'destructive',
      });
      return;
    }
    
    try {
      if (editingClass) {
        const updateData: any = { id: editingClass._id, ...formData };
        if (!updateData.branchId) delete updateData.branchId;
        await updateClassMutation.mutateAsync(updateData);
      } else {
        // Only send branchId if it's provided (for super admins)
        const createData = { ...formData };
        if (!createData.branchId || createData.branchId === '') {
          delete createData.branchId;
        }
        await createClassMutation.mutateAsync(createData);
      }
      
      setIsDialogOpen(false);
      resetForm();
    } catch (error) {
      // Error handling is done in the mutation hooks
    }
  };

  const handleEdit = (classItem: any) => {
    setEditingClass(classItem);
    setFormData({
      name: classItem.name,
      academicYear: classItem.academicYear,
      status: classItem.status,
      branchId: classItem.branchId || '',
    });
    setIsDialogOpen(true);
  };

  const renderStatusBadge = (status: string) => (
    <span className={`text-xs px-2 py-1 rounded-full ${
      status === 'active'
        ? 'bg-green-100 text-green-800'
        : 'bg-gray-100 text-gray-800'
    }`}>
      {status}
    </span>
  );

  const handleDelete = (id: string, className: string) => {
    confirm(
      {
        title: 'Delete Class',
        description: `Are you sure you want to delete "${className}"? This action cannot be undone.`,
        confirmText: 'Delete',
        variant: 'destructive'
      },
      async () => {
        try {
          await deleteClassMutation.mutateAsync(id);
        } catch (error) {
          // Error handling is done in the mutation hook
        }
      }
    );
  };



  // Show permission error if user doesn't have access
  if (!hasClassesReadPermission) {
    return (
      <AppLayout>
        <div className="flex items-center justify-center min-h-[400px]">
          <div className="text-center">
            <AlertCircle className="w-16 h-16 text-muted-foreground mx-auto mb-4" />
            <h2 className="text-2xl font-semibold mb-2">Access Denied</h2>
            <p className="text-muted-foreground mb-4">
              You don't have permission to view classes.
            </p>
            <p className="text-sm text-muted-foreground">
              Contact your administrator to request access.
            </p>
          </div>
        </div>
      </AppLayout>
    );
  }

  return (
    <AppLayout>
      <div className="min-w-0 space-y-4 md:space-y-6">
        <PageHeader
          title="Classes Management"
          subtitle="Manage class structures and academic years"
          icon={GraduationCap}
          className="min-w-0 [&_h1]:text-xl md:[&_h1]:text-2xl [&_h1+div]:text-xs md:[&_h1+div]:text-sm"
        >
          {(hasClassesCreatePermission || hasClassesUpdatePermission) && (
            <Dialog open={isDialogOpen} onOpenChange={(open) => {
              setIsDialogOpen(open);
              if (!open) resetForm();
            }}>
              {hasClassesCreatePermission && (
              <DialogTrigger asChild>
                <Button className="gap-2">
                  <Plus className="w-4 h-4" />
                  Add Class
                </Button>
              </DialogTrigger>
              )}
            <DialogContent className="max-w-md">
              <DialogHeader>
                <DialogTitle>{editingClass ? 'Edit Class' : 'Add New Class'}</DialogTitle>
                <DialogDescription>
                  {editingClass ? 'Update class information' : 'Create a new class for your branch'}
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="name">Class Name *</Label>
                  <Input
                    id="name"
                    placeholder="e.g., Class 10, Grade 5, Nursery"
                    value={formData.name}
                    onChange={e => setFormData({ ...formData, name: e.target.value })}
                    required
                  />
                </div>
                {(user?.role === 'platform_admin' || user?.role === 'org_admin') && (
                  <div className="space-y-2">
                    <Label htmlFor="branchId">Branch {!editingClass && '*'}</Label>
                    <Select
                      value={formData.branchId}
                      onValueChange={(value) => setFormData({ ...formData, branchId: value, academicYear: '' })}
                      required={!editingClass}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Select a branch" />
                      </SelectTrigger>
                      <SelectContent>
                        {branches.length === 0 ? (
                          <SelectItem value="no-branches" disabled>
                            No branches available
                          </SelectItem>
                        ) : (
                          branches.map(branch => (
                            <SelectItem key={branch.id || branch._id} value={branch.id || branch._id}>
                              {branch.name} ({branch.code})
                            </SelectItem>
                          ))
                        )}
                      </SelectContent>
                    </Select>
                  </div>
                )}
                <div className="space-y-2">
                  <Label htmlFor="academicYear">Academic Year *</Label>
                  {(isOrgOrPlatformAdmin ? formData.branchId : user?.branchId) ? (
                    academicYears.length === 0 ? (
                      <div className="flex items-center gap-2 text-sm text-amber-600 border border-amber-200 bg-amber-50 rounded-md px-3 py-2">
                        <AlertCircle className="w-4 h-4 shrink-0" />
                        No academic years added for this branch. Please add academic years first.
                      </div>
                    ) : (
                      <Select
                        value={formData.academicYear}
                        onValueChange={(value) => setFormData({ ...formData, academicYear: value })}
                        required
                      >
                        <SelectTrigger>
                          <SelectValue placeholder="Select academic year" />
                        </SelectTrigger>
                        <SelectContent>
                          {academicYears.map((ay) => (
                            <SelectItem key={ay._id} value={ay.name}>
                              {ay.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )
                  ) : (
                    <div className="flex items-center gap-2 text-sm text-muted-foreground border rounded-md px-3 py-2">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      {isOrgOrPlatformAdmin ? 'Select a branch first' : 'Branch not assigned'}
                    </div>
                  )}
                </div>
                <div className="space-y-2">
                  <Label htmlFor="status">Status</Label>
                  <Select
                    value={formData.status}
                    onValueChange={(value: 'active' | 'inactive') => setFormData({ ...formData, status: value })}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="active">Active</SelectItem>
                      <SelectItem value="inactive">Inactive</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex justify-end gap-2">
                  <Button type="button" variant="outline" onClick={() => setIsDialogOpen(false)}>
                    Cancel
                  </Button>
                  <Button type="submit" disabled={createClassMutation.isPending || updateClassMutation.isPending}>
                    {(createClassMutation.isPending || updateClassMutation.isPending) && (
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    )}
                    {editingClass ? 'Update' : 'Add'} Class
                  </Button>
                </div>
              </form>
            </DialogContent>
          </Dialog>
          )}
        </PageHeader>

        <Card className="min-w-0">
          <CardHeader className="p-3 sm:p-4 md:p-6">
            <div className="flex min-w-0 flex-col gap-3 md:flex-row md:items-center md:gap-4">
              <div className="relative min-w-0 w-full md:w-auto md:flex-1 md:basis-0">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground w-4 h-4" />
                <Input
                  placeholder="Search by class name or academic year..."
                  value={searchTerm}
                  onChange={e => {
                    setSearchTerm(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="h-10 w-full min-w-0 pl-10"
                />
              </div>
              {showBranchUi && (
              <div className="w-full md:w-[220px] md:flex-none md:shrink-0">
                <Select
                  value={selectedBranchId}
                  onValueChange={(value) => {
                    setSelectedBranchId(value);
                    setCurrentPage(1);
                  }}
                >
                  <SelectTrigger className="h-10 w-full min-w-0">
                    <SelectValue placeholder="Filter by branch" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Branches</SelectItem>
                    {(user?.role === 'platform_admin' || user?.role === 'org_admin') ? (
                      branches.map((branch) => (
                        <SelectItem key={branch.id || branch._id} value={branch.id || branch._id}>
                          {branch.name}
                        </SelectItem>
                      ))
                    ) : user?.branchId ? (
                      <SelectItem value={user.branchId}>My Branch</SelectItem>
                    ) : null}
                  </SelectContent>
                </Select>
              </div>
              )}
            </div>
          </CardHeader>
          <CardContent className="p-3 pt-0 sm:p-4 sm:pt-0 md:p-6 md:pt-0">
            {isLoading ? (
              <div className="flex justify-center py-12">
                <Loader2 className="w-8 h-8 animate-spin" />
              </div>
            ) : error ? (
              <div className="text-center py-12">
                <p className="text-destructive">Error loading classes</p>
                <p className="text-sm text-muted-foreground mt-2">
                  {error?.message || 'Unknown error occurred'}
                </p>
                <Button 
                  variant="outline" 
                  className="mt-4"
                  onClick={() => window.location.reload()}
                >
                  Retry
                </Button>
              </div>
            ) : (
              <div className="space-y-4">
                {classes.length === 0 ? (
                  <div className="text-center py-12">
                    <GraduationCap className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
                    <p className="text-muted-foreground">No classes found</p>
                  </div>
                ) : (
                  <>
            {hasClassesDeletePermission && (
            <BulkActionBar count={selection.count} onClear={selection.clear}><Button size="sm" variant="destructive" className="h-7 gap-1" onClick={handleBulkDelete}><Trash2 className="h-3.5 w-3.5" /> Delete</Button></BulkActionBar>
            )}

                    <div className="md:hidden space-y-3">
                      {hasClassesDeletePermission && (
                        <div className="flex items-center gap-2 px-0.5">
                          <Checkbox
                            checked={selection.allSelected(classes)}
                            onCheckedChange={() => selection.toggleAll(classes)}
                            aria-label="Select all"
                          />
                          <span className="text-sm text-muted-foreground">Select all</span>
                        </div>
                      )}
                      {classes.map(classItem => (
                        <div
                          key={classItem._id}
                          className="min-w-0 rounded-lg border bg-background p-3 space-y-2.5"
                        >
                          <div className="flex items-start gap-2.5 min-w-0">
                            {hasClassesDeletePermission && (
                              <div className="pt-0.5 shrink-0">
                                <Checkbox
                                  checked={selection.isSelected(classItem)}
                                  onCheckedChange={() => selection.toggle(classItem)}
                                  aria-label={`Select ${classItem.name}`}
                                />
                              </div>
                            )}
                            <div className="min-w-0 flex-1">
                              <p className="font-semibold text-[15px] leading-snug break-words">
                                {classItem.name}
                              </p>
                              <p className="mt-1 text-sm text-muted-foreground break-words">
                                Academic Year: {classItem.academicYear}
                              </p>
                              {showBranchUi && (
                                <p className="mt-0.5 text-sm text-muted-foreground break-words">
                                  Branch: {getBranchName(classItem.branchId) || '—'}
                                </p>
                              )}
                              <div className="mt-1.5 flex items-center gap-1.5">
                                <span className="text-sm text-muted-foreground">Status:</span>
                                {renderStatusBadge(classItem.status)}
                              </div>
                            </div>
                          </div>
                          <div className="flex flex-wrap gap-2">
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-10 min-w-0"
                              onClick={() => setViewingClass(classItem)}
                            >
                              View Details
                            </Button>
                            {hasClassesUpdatePermission && (
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-10 w-10 p-0 shrink-0"
                                onClick={() => handleEdit(classItem)}
                                aria-label={`Edit ${classItem.name}`}
                              >
                                <Edit className="w-4 h-4" />
                              </Button>
                            )}
                            {hasClassesDeletePermission && (
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-10 w-10 p-0 shrink-0"
                                onClick={() => handleDelete(classItem._id, classItem.name)}
                                disabled={deleteClassMutation.isPending}
                                aria-label={`Delete ${classItem.name}`}
                              >
                                {deleteClassMutation.isPending ? (
                                  <Loader2 className="w-4 h-4 animate-spin" />
                                ) : (
                                  <Trash2 className="w-4 h-4" />
                                )}
                              </Button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="hidden md:block overflow-x-auto">
                      <table className="w-full border-collapse">
                        <thead>
                          <tr className="border-b bg-muted/50">
                            {hasClassesDeletePermission && (
                            <th className="w-10 whitespace-nowrap p-3"><Checkbox checked={selection.allSelected(classes)} onCheckedChange={() => selection.toggleAll(classes)} aria-label="Select all" /></th>
                            )}
                  <th className="whitespace-nowrap text-left p-3 font-semibold">Class Name</th>
                            <th className="whitespace-nowrap text-left p-3 font-semibold">Academic Year</th>
                            {showBranchUi && (
                            <th className="whitespace-nowrap text-left p-3 font-semibold">Branch</th>
                            )}
                            <th className="whitespace-nowrap text-left p-3 font-semibold">Status</th>
                            <th className="whitespace-nowrap text-left p-3 font-semibold">Created Date</th>
                            {showClassActions && (
                            <th className="whitespace-nowrap text-right p-3 font-semibold">Actions</th>
                            )}
                          </tr>
                        </thead>
                        <tbody>
                          {classes.map(classItem => (
                            <tr key={classItem._id} className="border-b hover:bg-muted/30">
                    {hasClassesDeletePermission && (
                    <td className="w-10 whitespace-nowrap p-3" onClick={e => e.stopPropagation()}><Checkbox checked={selection.isSelected(classItem)} onCheckedChange={() => selection.toggle(classItem)} aria-label="Select row" /></td>
                    )}
                              <td className="whitespace-nowrap p-3">
                                <span className="font-semibold">{classItem.name}</span>
                              </td>
                              <td className="whitespace-nowrap p-3">
                                <span className="text-sm">{classItem.academicYear}</span>
                              </td>
                              {showBranchUi && (
                              <td className="whitespace-nowrap p-3">
                                <span className="text-sm text-muted-foreground">
                                  {getBranchName(classItem.branchId) || '—'}
                                </span>
                              </td>
                              )}
                              <td className="whitespace-nowrap p-3">
                                {renderStatusBadge(classItem.status)}
                              </td>
                              <td className="whitespace-nowrap p-3">
                                <span className="text-sm text-muted-foreground">
                                  {new Date(classItem.createdAt).toLocaleDateString()}
                                </span>
                              </td>
                              {showClassActions && (
                              <td className="whitespace-nowrap p-3">
                                <div className="flex gap-2 justify-end">
                                  {hasClassesUpdatePermission && (
                                  <Button size="sm" variant="outline" onClick={() => handleEdit(classItem)}>
                                    <Edit className="w-4 h-4" />
                                  </Button>
                                  )}
                                  {hasClassesDeletePermission && (
                                  <Button 
                                    size="sm" 
                                    variant="outline" 
                                    onClick={() => handleDelete(classItem._id, classItem.name)}
                                    disabled={deleteClassMutation.isPending}
                                  >
                                    {deleteClassMutation.isPending ? (
                                      <Loader2 className="w-4 h-4 animate-spin" />
                                    ) : (
                                      <Trash2 className="w-4 h-4" />
                                    )}
                                  </Button>
                                  )}
                                </div>
                              </td>
                              )}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    
                    {pagination && pagination.totalPages > 1 && (
                      <div className="flex flex-wrap justify-center items-center gap-2 mt-4 md:mt-6">
                        <Button
                          variant="outline"
                          onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                          disabled={currentPage === 1}
                        >
                          Previous
                        </Button>
                        <span className="flex items-center px-2 text-sm md:px-4">
                          Page {currentPage} of {pagination.totalPages}
                        </span>
                        <Button
                          variant="outline"
                          onClick={() => setCurrentPage(prev => Math.min(pagination.totalPages, prev + 1))}
                          disabled={currentPage === pagination.totalPages}
                        >
                          Next
                        </Button>
                      </div>
                    )}
                  </>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
      <Dialog open={!!viewingClass} onOpenChange={(open) => { if (!open) setViewingClass(null); }}>
        <DialogContent className="max-w-md mx-2">
          <DialogHeader>
            <DialogTitle>Class Details</DialogTitle>
            <DialogDescription>
              {viewingClass?.name || 'View class information'}
            </DialogDescription>
          </DialogHeader>
          {viewingClass && (
            <div className="space-y-3 text-sm min-w-0">
              <div>
                <span className="text-muted-foreground">Class Name</span>
                <p className="font-medium break-words">{viewingClass.name}</p>
              </div>
              <div>
                <span className="text-muted-foreground">Academic Year</span>
                <p className="font-medium break-words">{viewingClass.academicYear}</p>
              </div>
              {showBranchUi && (
                <div>
                  <span className="text-muted-foreground">Branch</span>
                  <p className="font-medium break-words">{getBranchName(viewingClass.branchId) || '—'}</p>
                </div>
              )}
              <div>
                <span className="text-muted-foreground">Status</span>
                <div className="mt-1">{renderStatusBadge(viewingClass.status)}</div>
              </div>
              <div>
                <span className="text-muted-foreground">Created Date</span>
                <p className="font-medium">
                  {viewingClass.createdAt ? new Date(viewingClass.createdAt).toLocaleDateString() : '—'}
                </p>
              </div>
              <div className="flex flex-wrap justify-end gap-2 pt-2">
                <Button variant="outline" className="h-10" onClick={() => setViewingClass(null)}>
                  Close
                </Button>
                {hasClassesUpdatePermission && (
                  <Button
                    className="h-10"
                    onClick={() => {
                      const classToEdit = viewingClass;
                      setViewingClass(null);
                      handleEdit(classToEdit);
                    }}
                  >
                    Edit
                  </Button>
                )}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
      <ConfirmationComponent />
    </AppLayout>
  );
};

export default Classes;