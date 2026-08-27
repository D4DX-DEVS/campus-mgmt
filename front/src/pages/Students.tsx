import { useState, useEffect, useRef, useMemo } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { AppLayout } from '@/components/layout/AppLayout';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogTrigger } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { PhoneInput } from '@/components/ui/phone-input';
import { DataTable } from '@/components/ui/data-table';
import { Checkbox } from '@/components/ui/checkbox';
import { PromoteStudentsDialog } from '@/components/students/PromoteStudentsDialog';
import { TransferCertificateDialog } from '@/components/students/TransferCertificateDialog';
import { ImportStudentsDialog } from '@/components/students/ImportStudentsDialog';
import { StudentHostelSection } from '@/components/students/StudentHostelSection';
import { useConfirmation } from '@/hooks/useConfirmation';
import { Plus, Search, Edit, Trash2, UserCircle, Loader2, ArrowUpCircle, FileText, MoreHorizontal, Ban, CheckCircle, Users, Upload } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { useStudents, useCreateStudent, useUpdateStudent, useDeleteStudent } from '@/hooks/useStudents';
import { useClasses } from '@/hooks/useClasses';
import { useDivisionsByClass } from '@/hooks/useDivisions';
import { useBranches } from '@/hooks/useBranches';
import { useTransportRoutes, useCreateTransportRoute } from '@/hooks/useTransportRoutes';
import { QuickAddDialog, type QuickAddField } from '@/components/common/QuickAddDialog';
import { userHasAccess } from '@/utils/accessControl';
import { studentService } from '@/services/studentService';
import { promotionApi } from '@/services/promotionService';
import { formatters } from '@/utils/exportUtils';
import { createApiFilters, filterMappings, createExportDataFetcher } from '@/utils/apiFilters';
import { useAuth } from '@/contexts/AuthContext';

const Students = () => {
  const [searchTerm, setSearchTerm] = useState('');
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingStudent, setEditingStudent] = useState<any>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);
  const [filterValues, setFilterValues] = useState({});
  const [selectedStudents, setSelectedStudents] = useState<any[]>([]);
  const [isPromoteDialogOpen, setIsPromoteDialogOpen] = useState(false);
  const [isImportDialogOpen, setIsImportDialogOpen] = useState(false);
  const [isTransferDialogOpen, setIsTransferDialogOpen] = useState(false);
  const [transferStudent, setTransferStudent] = useState<any>(null);
  const [viewingStudent, setViewingStudent] = useState<any>(null);
  const [admissionNoLoading, setAdmissionNoLoading] = useState(false);
  const [suspendDialogOpen, setSuspendDialogOpen] = useState(false);
  const [suspendTarget, setSuspendTarget] = useState<any>(null);
  const [suspendForm, setSuspendForm] = useState({ suspensionReason: '', suspensionDate: new Date().toISOString().split('T')[0], suspensionEndDate: '' });
  const queryClient = useQueryClient();
  // Tracks which class+division combo we last generated for — prevents double-fire
  const generatedForRef = useRef<{ class: string; section: string } | null>(null);
  const { user } = useAuth();
  const { toast } = useToast();
  const { confirm, ConfirmationComponent } = useConfirmation();

  // API hooks with proper filter mapping
  const apiFilters = createApiFilters(
    currentPage,
    itemsPerPage,
    searchTerm,
    filterValues,
    filterMappings.students
  );

  const { data: studentsResponse, isLoading, error } = useStudents(apiFilters);

  const createStudentMutation = useCreateStudent();
  const updateStudentMutation = useUpdateStudent();
  const deleteStudentMutation = useDeleteStudent();

  const [formData, setFormData] = useState({
    admissionNo: '',
    name: '',
    class: '',
    section: '',
    dateOfBirth: '',
    dateOfAdmission: '',
    fatherName: '',
    fatherPhone: '',
    fatherEmail: '',
    fatherJobCompany: '',
    motherName: '',
    motherPhone: '',
    motherEmail: '',
    motherJobCompany: '',
    gender: '' as 'male' | 'female' | '',
    address: '',
    transport: 'none' as 'school' | 'own' | 'none',
    transportRoute: '',
  });

  // API hooks for classes and divisions
  const isAdminRole = user?.role === 'platform_admin' || user?.role === 'org_admin';
  const canCreateStudent = userHasAccess(user, { module: 'students', action: 'create' });
  const canUpdateStudent = userHasAccess(user, { module: 'students', action: 'update' });
  const canDeleteStudent = userHasAccess(user, { module: 'students', action: 'delete' });
  const showBranchFilter = user?.role !== 'teacher';
  const canReadTransportRoutes = userHasAccess(user, { module: 'transport_routes', action: 'read' });
  const canAddRoute = userHasAccess(user, { module: 'transport_routes', action: 'create' });
  const { data: branchesResponse } = useBranches(isAdminRole);
  const branches = branchesResponse?.data || [];
  const getBranchName = (branchId: string) => {
    const branch = branches.find((b: any) => (b.id || b._id) === branchId);
    return branch ? branch.name : '';
  };

  const { data: classesResponse } = useClasses({ status: 'active', limit: 100 });
  const { data: divisionsResponse, isLoading: divisionsLoading, isSuccess: divisionsLoaded, error: divisionsError } = useDivisionsByClass(formData.class);
  const selectedFilterClassId = (filterValues as any).class || '';
  const { data: filterDivisionsResponse } = useDivisionsByClass(selectedFilterClassId);
  // Determine the relevant branchId for filtering transport routes in the form:
  // - Editing: use the student's own branchId
  // - Creating (non-super_admin): use the logged-in user's branchId
  // - Creating (super_admin): no branch restriction — show all routes
  const formBranchId = editingStudent?.branchId || ((user?.role !== 'platform_admin' && user?.role !== 'org_admin') ? user?.branchId : undefined);

  // Load routes only while Add/Edit Student is open AND the user can read
  // transport_routes. Teachers lack that permission, so they must not call the API.
  // Params are memoized so typing in the form does not recreate the query key.
  const transportRouteParams = useMemo(
    () => ({
      status: 'active' as const,
      limit: 100,
      ...(formBranchId ? { branchId: formBranchId } : {}),
    }),
    [formBranchId]
  );
  const { data: transportRoutesResponse } = useTransportRoutes(
    transportRouteParams,
    isDialogOpen && canReadTransportRoutes
  );

  const classes = classesResponse?.data || [];
  const divisions = divisionsResponse?.data || [];
  const filterDivisions = filterDivisionsResponse?.data || [];
  const transportRoutes = transportRoutesResponse?.data || [];

  const createTransportRouteMutation = useCreateTransportRoute();
  const [routeQuickAddOpen, setRouteQuickAddOpen] = useState(false);
  const selectedBranchId = (filterValues as any).branch;
  const branchOptions = (branches.length > 0
    ? branches
        .filter((branch: any) => (branch.id || branch._id) && branch.name)
        .map((branch: any) => ({
          value: branch.id || branch._id,
          label: branch.name
        }))
    : user?.branchId
      ? [{ value: user.branchId, label: 'My Branch' }]
      : []
  );
  const classFilterSource = selectedBranchId
    ? classes.filter((cls: any) => cls.branchId === selectedBranchId)
    : classes;

  const TRANSPORT_ROUTE_FIELDS: QuickAddField[] = [
    { key: 'routeName', label: 'Route Name', required: true, placeholder: 'e.g. City Center' },
    { key: 'routeCode', label: 'Route Code', required: true, placeholder: 'e.g. R-01' },
    ...(isAdminRole
      ? [{ key: 'branchId', label: 'Branch', type: 'select' as const, required: true, options: branchOptions }]
      : []),
  ];

  const handleAddTransportRoute = async (values: Record<string, string>) => {
    const routeName = (values.routeName || '').trim();
    const routeCode = (values.routeCode || '').trim();
    if (!routeName || !routeCode) return;
    const branchId = values.branchId || formBranchId;
    try {
      const response = await createTransportRouteMutation.mutateAsync({
        routeName,
        routeCode,
        status: 'active',
        ...(branchId ? { branchId } : {}),
      } as any);
      const createdCode = (response as any)?.data?.routeCode || routeCode;
      setFormData((prev) => ({ ...prev, transportRoute: createdCode }));
      setRouteQuickAddOpen(false);
    } catch {
      // Error toast handled by the mutation hook.
    }
  };

  // Derive branch name from selected class
  const selectedClass = classes.find((cls: any) => cls._id === formData.class);
  const selectedClassBranchName = selectedClass ? getBranchName(selectedClass.branchId) : '';

  // Filter configuration
  const filterOptions = [
    ...(showBranchFilter
      ? [{
          key: 'branch',
          label: 'Branch',
          type: 'select' as const,
          options: branchOptions
        }]
      : []),
    {
      key: 'class',
      label: 'Class',
      type: 'select' as const,
      options: classFilterSource.filter((cls: any) => cls._id && cls.name).map((cls: any) => {
        const branchName = getBranchName(cls.branchId);
        return {
          value: cls._id,
          label: `${cls.name} (${cls.academicYear})${branchName ? ` — ${branchName}` : ''}`
        };
      })
    },
    {
      key: 'section',
      label: 'Division',
      type: 'select' as const,
      options: selectedFilterClassId
        ? filterDivisions
            .filter((division: any) => division.name)
            .map((division: any) => ({
              value: division.name,
              label: `Division ${division.name}`
            }))
        : []
    },
    {
      key: 'gender',
      label: 'Gender',
      type: 'select' as const,
      options: [
        { value: 'male', label: 'Male' },
        { value: 'female', label: 'Female' }
      ]
    },
    {
      key: 'transport',
      label: 'Transport',
      type: 'select' as const,
      options: [
        { value: 'school', label: 'School Transport' },
        { value: 'own', label: 'Own Transport' },
        { value: 'none', label: 'No Transport' }
      ]
    },
    {
      key: 'promoted',
      label: 'Promotion Status',
      type: 'select' as const,
      options: [
        { value: 'true', label: 'Promoted' },
        { value: 'false', label: 'Not Yet Promoted' }
      ]
    },
    {
      key: 'promotedYear',
      label: 'Promoted In Year',
      type: 'select' as const,
      options: Array.from(new Set(classes.map((c: any) => c.academicYear).filter(Boolean)))
        .sort((a: any, b: any) => b.localeCompare(a))
        .map((yr: any) => ({ value: yr, label: yr }))
    },
    {
      key: 'dateOfBirth',
      label: 'Date of Birth',
      type: 'dateRange' as const
    }
  ];

  // Export columns configuration
  const exportColumns = [
    { key: 'admissionNo', label: 'Admission No' },
    { key: 'name', label: 'Student Name' },
    { key: 'class', label: 'Class' },
    { key: 'section', label: 'Division' },
    { key: 'gender', label: 'Gender', formatter: formatters.capitalize },
    { key: 'dateOfBirth', label: 'Date of Birth', formatter: formatters.date },
    { key: 'dateOfAdmission', label: 'Date of Admission', formatter: formatters.date },
    { key: 'branchId', label: 'Branch', formatter: (value: any) => getBranchName(value) },
    { key: 'status', label: 'Status', formatter: (value: any) => value ? String(value).replace(/_/g, ' ').replace(/\b\w/g, (c: string) => c.toUpperCase()) : '' },
    { key: 'address', label: 'Address' },
    // Father details
    { key: 'fatherName', label: 'Father Name' },
    { key: 'fatherPhone', label: 'Father Phone' },
    { key: 'fatherEmail', label: 'Father Email' },
    { key: 'fatherJobCompany', label: 'Father Job / Company' },
    // Mother details
    { key: 'motherName', label: 'Mother Name' },
    { key: 'motherPhone', label: 'Mother Phone' },
    { key: 'motherEmail', label: 'Mother Email' },
    { key: 'motherJobCompany', label: 'Mother Job / Company' },
    // Transport details
    { key: 'transport', label: 'Transport Mode', formatter: formatters.capitalize },
    { key: 'transportRoute', label: 'Transport Route' }
  ];

  // Show error if divisions fail to load
  useEffect(() => {
    if (divisionsError) {
      console.error('Divisions error:', divisionsError);
      toast({
        title: 'Error',
        description: 'Something went wrong while loading divisions for the selected class. Please try again.',
        variant: 'destructive',
      });
    }
  }, [divisionsError, toast]);

  // Debug: Log when class changes
  useEffect(() => {
    if (formData.class) {
    }
  }, [formData.class, divisionsResponse, divisionsLoading, divisions]);

  const resetForm = () => {
    setFormData({
      admissionNo: '',
      name: '',
      class: '',
      section: '',
      dateOfBirth: '',
      dateOfAdmission: '',
      fatherName: '',
      fatherPhone: '',
      fatherEmail: '',
      fatherJobCompany: '',
      motherName: '',
      motherPhone: '',
      motherEmail: '',
      motherJobCompany: '',
      gender: '',
      address: '',
      transport: 'none',
      transportRoute: '',
    });
    setEditingStudent(null);
  };

  // Reset section when class changes
  useEffect(() => {
    if (formData.class && formData.section) {
      const validSections = divisions.map(d => d.name);
      if (!validSections.includes(formData.section)) {
        setFormData(prev => ({ ...prev, section: '' }));
      }
    }
  }, [formData.class, divisions]);

  // Reset ref + clear admission no whenever class changes (new student only)
  useEffect(() => {
    if (editingStudent) return;
    generatedForRef.current = null;
    setFormData(prev => ({ ...prev, admissionNo: '' }));
  }, [formData.class, editingStudent]); // eslint-disable-line react-hooks/exhaustive-deps

  // Generate admission number once divisions have actually loaded (isSuccess ensures real fetch completed)
  useEffect(() => {
    if (editingStudent || !formData.class || !divisionsLoaded) return;

    const section = divisions.length === 0 ? '' : formData.section;

    // For classes that have divisions, wait for a section to be picked
    if (divisions.length > 0 && !formData.section) return;

    // Skip if we already generated for this exact class+section combo
    const prev = generatedForRef.current;
    if (prev && prev.class === formData.class && prev.section === section) return;

    generatedForRef.current = { class: formData.class, section };
    setAdmissionNoLoading(true);
    studentService.getNextAdmissionNo(formData.class, section)
      .then(admissionNo => setFormData(p => ({ ...p, admissionNo })))
      .catch(() => { generatedForRef.current = null; })
      .finally(() => setAdmissionNoLoading(false));
  }, [formData.class, formData.section, editingStudent, divisionsLoaded, divisions.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!editingStudent && !formData.admissionNo) {
      toast({
        title: 'Missing Admission No',
        description: divisions.length > 0 && !formData.section
          ? 'Please select a division/section first to auto-generate the admission number.'
          : 'Admission number could not be generated. Please select a class first.',
        variant: 'destructive',
      });
      return;
    }
    
    try {
      if (editingStudent) {
        await updateStudentMutation.mutateAsync({
          id: editingStudent._id,
          data: formData
        });
      } else {
        await createStudentMutation.mutateAsync(formData);
      }
      
      setIsDialogOpen(false);
      resetForm();
    } catch (error) {
      // Error handling is done in the mutation hooks
    }
  };
  const handleEdit = (student: any) => {
    setEditingStudent(student);
    setFormData({
      admissionNo: student.admissionNo,
      name: student.name,
      class: student.classId || student.class,
      section: student.section,
      dateOfBirth: student.dateOfBirth ? student.dateOfBirth.split('T')[0] : '',
      dateOfAdmission: student.dateOfAdmission ? student.dateOfAdmission.split('T')[0] : '',
      fatherName: student.fatherName || student.guardianName || '',
      fatherPhone: student.fatherPhone || student.guardianPhone || '',
      fatherEmail: student.fatherEmail || student.guardianEmail || '',
      fatherJobCompany: student.fatherJobCompany || '',
      motherName: student.motherName || '',
      motherPhone: student.motherPhone || '',
      motherEmail: student.motherEmail || '',
      motherJobCompany: student.motherJobCompany || '',
      gender: student.gender || '',
      address: student.address,
      transport: student.transport,
      transportRoute: student.transportRoute || '',
    });
    setIsDialogOpen(true);
  };

  const handleDelete = (id: string, studentName: string) => {
    confirm(
      {
        title: 'Delete Student',
        description: `Are you sure you want to delete "${studentName}"? This action cannot be undone and will remove all associated records.`,
        confirmText: 'Delete',
        variant: 'destructive'
      },
      () => {
        deleteStudentMutation.mutate(id);
      }
    );
  };

  // Get data from API (already filtered and paginated)
  const students = studentsResponse?.data || [];
  const pagination = studentsResponse?.pagination;

  // Filter handlers
  const handleFilterChange = (values: any) => {
    const nextValues = { ...values };
    if (nextValues.branch && nextValues.class) {
      const selectedClassForFilter = classes.find((cls: any) => cls._id === nextValues.class);
      if (selectedClassForFilter && selectedClassForFilter.branchId !== nextValues.branch) {
        nextValues.class = '';
        nextValues.section = '';
      }
    }
    if (nextValues.class !== (filterValues as any).class) {
      nextValues.section = '';
    }
    setFilterValues(nextValues);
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

  const handleSelectStudent = (student: any, checked: boolean) => {
    if (checked) {
      setSelectedStudents([...selectedStudents, student]);
    } else {
      setSelectedStudents(selectedStudents.filter(s => s._id !== student._id));
    }
  };

  const handleSelectAll = (checked: boolean) => {
    if (checked) {
      setSelectedStudents(studentsResponse?.data || []);
    } else {
      setSelectedStudents([]);
    }
  };

  const handleTransferClick = (student: any) => {
    setTransferStudent(student);
    setIsTransferDialogOpen(true);
  };

  const handleSuspend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!suspendTarget) return;
    try {
      await studentService.suspendStudent(suspendTarget._id, suspendForm);
      toast({ title: 'Success', description: `${suspendTarget.name} has been suspended` });
      setSuspendDialogOpen(false);
      setSuspendForm({ suspensionReason: '', suspensionDate: new Date().toISOString().split('T')[0], suspensionEndDate: '' });
      queryClient.invalidateQueries({ queryKey: ['students'] });
    } catch (error: any) {
      toast({ title: 'Error', description: error.response?.data?.message || 'Something went wrong while suspending the student. Please try again.', variant: 'destructive' });
    }
  };

  const handleRevertPromotion = async (student: any) => {
    const lastPromotion = (student.promotionHistory || []).slice().reverse().find((h: any) => h.status === 'promoted');
    const fromClass = lastPromotion ? `${lastPromotion.fromClass}${lastPromotion.fromSection ? ' - ' + lastPromotion.fromSection : ''}` : 'previous class';
    confirm(
      {
        title: 'Revert Promotion',
        description: `Revert promotion for "${student.name}"? They will be moved back to ${fromClass}.`,
        confirmText: 'Revert',
        variant: 'destructive' as const,
      },
      async () => {
        try {
          const res = await promotionApi.revert(student._id);
          toast({ title: 'Success', description: res.message });
          refreshStudents();
        } catch (error: any) {
          toast({ title: 'Error', description: error.response?.data?.message || 'Failed to revert promotion.', variant: 'destructive' });
        }
      }
    );
  };

  const handleRevokeSuspension = async (student: any) => {
    confirm(
      {
        title: 'Revoke Suspension',
        description: `Are you sure you want to revoke suspension for "${student.name}"?`,
        confirmText: 'Revoke',
      },
      async () => {
        try {
          await studentService.revokeSuspension(student._id);
          toast({ title: 'Success', description: `Suspension revoked for ${student.name}` });
          queryClient.invalidateQueries({ queryKey: ['students'] });
        } catch (error: any) {
          toast({ title: 'Error', description: error.response?.data?.message || 'Something went wrong while revoking the suspension. Please try again.', variant: 'destructive' });
        }
      }
    );
  };

  const getStudentStatusBadge = (status: string) => {
    const colors: Record<string, string> = {
      active: 'bg-green-100 text-green-800',
      inactive: 'bg-gray-100 text-gray-800',
      suspended: 'bg-red-100 text-red-800',
      tc_issued: 'bg-orange-100 text-orange-800',
    };
    const labels: Record<string, string> = {
      active: 'Active',
      inactive: 'Inactive',
      suspended: 'Suspended',
      tc_issued: 'TC Issued',
    };
    return (
      <span className={`text-xs px-2 py-1 rounded-full ${colors[status] || 'bg-gray-100 text-gray-800'}`}>
        {labels[status] || status}
      </span>
    );
  };

  const refreshStudents = () => {
    queryClient.invalidateQueries({ queryKey: ['students'] });
    setSelectedStudents([]);
  };

  if (error) {
    return (
      <AppLayout>
        <div className="flex items-center justify-center h-64">
          <div className="text-center">
            <p className="text-destructive mb-4">Failed to load students</p>
            <Button onClick={() => window.location.reload()}>Retry</Button>
          </div>
        </div>
      </AppLayout>
    );
  }

  return (
    <AppLayout>
      <div className="min-w-0 space-y-4 md:space-y-6">
        <PageHeader title="Students Management" subtitle="Manage student records and information" icon={Users}>
          <div className="flex flex-wrap gap-2">
            {canUpdateStudent && selectedStudents.length > 0 && (
              <Button 
                variant="outline" 
                className="gap-2"
                onClick={() => setIsPromoteDialogOpen(true)}
              >
                <ArrowUpCircle className="w-4 h-4" />
                Promote ({selectedStudents.length})
              </Button>
            )}
            {canCreateStudent && (
              <Button
                variant="outline"
                className="gap-2"
                onClick={() => setIsImportDialogOpen(true)}
              >
                <Upload className="w-4 h-4" />
                Import
              </Button>
            )}
            {(canCreateStudent || canUpdateStudent) && (
            <Dialog open={isDialogOpen} onOpenChange={(open) => {
              setIsDialogOpen(open);
              if (!open) resetForm();
            }}>
              {canCreateStudent && (
              <DialogTrigger asChild>
                <Button className="gap-2">
                <Plus className="w-4 h-4" />
                Add Student
              </Button>
            </DialogTrigger>
              )}
            <DialogContent className="mx-0 flex w-[calc(100%-1rem)] max-h-[90dvh] max-w-[calc(100vw-1rem)] flex-col gap-0 overflow-hidden p-0 sm:w-full sm:max-w-2xl">
              <DialogHeader className="shrink-0 space-y-1 px-4 pb-3 pr-12 pt-4 text-left sm:px-6">
                <DialogTitle className="text-base sm:text-lg">{editingStudent ? 'Edit Student' : 'Add New Student'}</DialogTitle>
                <DialogDescription className="text-xs sm:text-sm">
                  {editingStudent ? 'Update student information' : 'Enter student details to add them to the system'}
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
                <div className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto px-4 py-3 sm:px-6 sm:py-4">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 [&>*]:min-w-0">
                  <div className="space-y-2">
                    <Label htmlFor="student-admissionNo">Admission No *</Label>
                    <div className="relative">
                      <Input
                        id="student-admissionNo"
                        name="admissionNo"
                        autoComplete="off"
                        value={formData.admissionNo}
                        readOnly
                        placeholder={!editingStudent ? 'Auto-generated after class selection' : ''}
                        className="bg-muted cursor-not-allowed"
                        required
                      />
                      {admissionNoLoading && (
                        <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 animate-spin text-muted-foreground" />
                      )}
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="student-name">Full Name *</Label>
                    <Input
                      id="student-name"
                      name="name"
                      autoComplete="name"
                      value={formData.name}
                      onChange={e => setFormData({ ...formData, name: e.target.value })}
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="student-class">Class *</Label>
                    <Select
                      value={formData.class}
                      onValueChange={(value) => setFormData({ ...formData, class: value, section: '' })}
                    >
                      <SelectTrigger id="student-class" name="class">
                        <SelectValue placeholder="Select class" />
                      </SelectTrigger>
                      <SelectContent>
                        {classes.map((cls: any) => {
                          const branchName = getBranchName(cls.branchId);
                          return (
                            <SelectItem key={cls._id} value={cls._id}>
                              {cls.name} ({cls.academicYear}){branchName ? ` — ${branchName}` : ''}
                            </SelectItem>
                          );
                        })}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="student-branch">Branch</Label>
                    <Input
                      id="student-branch"
                      name="branch"
                      autoComplete="off"
                      value={selectedClassBranchName}
                      readOnly
                      placeholder="Auto-filled from class"
                      className="bg-muted cursor-not-allowed"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="student-section">Division/Section *</Label>
                    <Select
                      value={formData.section}
                      onValueChange={(value) => setFormData({ ...formData, section: value })}
                      disabled={!formData.class || divisionsLoading}
                    >
                      <SelectTrigger id="student-section" name="section">
                        <SelectValue placeholder={
                          !formData.class 
                            ? "Select class first" 
                            : divisionsLoading 
                              ? "Loading divisions..." 
                              : divisions.length === 0 
                                ? "No divisions available"
                                : "Select division/section"
                        } />
                      </SelectTrigger>
                      <SelectContent>
                        {divisionsLoading ? (
                          <SelectItem value="loading" disabled>
                            <div className="flex items-center gap-2">
                              <Loader2 className="w-4 h-4 animate-spin" />
                              Loading divisions...
                            </div>
                          </SelectItem>
                        ) : divisions.length === 0 ? (
                          <SelectItem value="no-divisions" disabled>
                            No divisions available for this class
                          </SelectItem>
                        ) : (
                          divisions.map((division: any) => (
                            <SelectItem key={division._id} value={division.name}>
                              <div className="flex flex-col">
                                <span className="font-medium">Division {division.name}</span>
                                <span className="text-xs text-muted-foreground">
                                  Capacity: {division.capacity} | Available: {division.availableCapacity || division.capacity}
                                  {division.classTeacherName && ` | Teacher: ${division.classTeacherName}`}
                                </span>
                              </div>
                            </SelectItem>
                          ))
                        )}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="student-dateOfBirth">Date of Birth *</Label>
                    <Input
                      id="student-dateOfBirth"
                      name="dateOfBirth"
                      type="date"
                      autoComplete="bday"
                      value={formData.dateOfBirth}
                      onChange={e => setFormData({ ...formData, dateOfBirth: e.target.value })}
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="student-dateOfAdmission">Date of Admission *</Label>
                    <Input
                      id="student-dateOfAdmission"
                      name="dateOfAdmission"
                      type="date"
                      autoComplete="off"
                      value={formData.dateOfAdmission}
                      onChange={e => setFormData({ ...formData, dateOfAdmission: e.target.value })}
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="student-fatherName">Father's Name *</Label>
                    <Input
                      id="student-fatherName"
                      name="fatherName"
                      autoComplete="section-father name"
                      value={formData.fatherName}
                      onChange={e => setFormData({ ...formData, fatherName: e.target.value })}
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="student-fatherPhone">Father's Phone *</Label>
                    <PhoneInput
                      id="student-fatherPhone"
                      name="fatherPhone"
                      autoComplete="section-father tel"
                      value={formData.fatherPhone}
                      onChange={(value) => setFormData({ ...formData, fatherPhone: value })}
                      placeholder="Enter phone number"
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="student-fatherEmail">Father's Email</Label>
                    <Input
                      id="student-fatherEmail"
                      name="fatherEmail"
                      type="email"
                      autoComplete="section-father email"
                      value={formData.fatherEmail}
                      onChange={e => setFormData({ ...formData, fatherEmail: e.target.value })}
                    />
                  </div>
                  <div className="col-span-1 space-y-2 sm:col-span-2">
                    <Label htmlFor="student-fatherJobCompany">Father's Job & Company</Label>
                    <Input
                      id="student-fatherJobCompany"
                      name="fatherJobCompany"
                      autoComplete="section-father organization"
                      placeholder="e.g., Software Engineer at ABC Corp"
                      value={formData.fatherJobCompany}
                      onChange={e => setFormData({ ...formData, fatherJobCompany: e.target.value })}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="student-motherName">Mother's Name</Label>
                    <Input
                      id="student-motherName"
                      name="motherName"
                      autoComplete="section-mother name"
                      value={formData.motherName}
                      onChange={e => setFormData({ ...formData, motherName: e.target.value })}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="student-motherPhone">Mother's Phone</Label>
                    <PhoneInput
                      id="student-motherPhone"
                      name="motherPhone"
                      autoComplete="section-mother tel"
                      value={formData.motherPhone}
                      onChange={(value) => setFormData({ ...formData, motherPhone: value })}
                      placeholder="Enter phone number"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="student-motherEmail">Mother's Email</Label>
                    <Input
                      id="student-motherEmail"
                      name="motherEmail"
                      type="email"
                      autoComplete="section-mother email"
                      value={formData.motherEmail}
                      onChange={e => setFormData({ ...formData, motherEmail: e.target.value })}
                    />
                  </div>
                  <div className="col-span-1 space-y-2 sm:col-span-2">
                    <Label htmlFor="student-motherJobCompany">Mother's Job & Company</Label>
                    <Input
                      id="student-motherJobCompany"
                      name="motherJobCompany"
                      autoComplete="section-mother organization"
                      placeholder="e.g., Teacher at XYZ School"
                      value={formData.motherJobCompany}
                      onChange={e => setFormData({ ...formData, motherJobCompany: e.target.value })}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="student-gender">Gender *</Label>
                    <Select
                      value={formData.gender}
                      onValueChange={(value: 'male' | 'female') => setFormData({ ...formData, gender: value })}
                    >
                      <SelectTrigger id="student-gender" name="gender">
                        <SelectValue placeholder="Select gender" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="male">Male</SelectItem>
                        <SelectItem value="female">Female</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="student-transport">Transport</Label>
                    <Select
                      value={formData.transport}
                      onValueChange={(value: 'school' | 'own' | 'none') => setFormData({ ...formData, transport: value })}
                    >
                      <SelectTrigger id="student-transport" name="transport">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">No Transport</SelectItem>
                        <SelectItem value="school">School Transport</SelectItem>
                        <SelectItem value="own">Own Transport</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  {formData.transport === 'school' && (
                    <div className="col-span-1 space-y-2 sm:col-span-2">
                      <div className="flex items-center justify-between">
                        <Label htmlFor="student-transportRoute">Transport Route</Label>
                        {canAddRoute && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="h-7 px-2 text-xs"
                            onClick={() => setRouteQuickAddOpen(true)}
                          >
                            <Plus className="h-3.5 w-3.5 mr-1" /> Add new
                          </Button>
                        )}
                      </div>
                      <Select
                        value={formData.transportRoute}
                        onValueChange={(value) => setFormData({ ...formData, transportRoute: value })}
                      >
                        <SelectTrigger id="student-transportRoute" name="transportRoute">
                          <SelectValue placeholder="Select transport route" />
                        </SelectTrigger>
                        <SelectContent>
                          {transportRoutes.map((route: any) => (
                            <SelectItem key={route._id} value={route.routeCode}>
                              {route.routeName} ({route.routeCode})
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <QuickAddDialog
                        open={routeQuickAddOpen}
                        onOpenChange={setRouteQuickAddOpen}
                        title="Add Transport Route"
                        description="Create a new transport route and it will be selected automatically."
                        fields={TRANSPORT_ROUTE_FIELDS}
                        onSubmit={handleAddTransportRoute}
                        submitting={createTransportRouteMutation.isPending}
                      />
                    </div>
                  )}
                </div>
                <div className="mt-3 space-y-2 sm:mt-4">
                  <Label htmlFor="student-address">Address *</Label>
                  <Textarea
                    id="student-address"
                    name="address"
                    autoComplete="street-address"
                    value={formData.address}
                    onChange={e => setFormData({ ...formData, address: e.target.value })}
                    required
                    rows={3}
                    placeholder="Enter full address"
                    className="w-full"
                  />
                </div>
                </div>
                <div className="flex shrink-0 flex-col-reverse gap-2 border-t bg-background px-4 py-3 sm:flex-row sm:justify-end sm:px-6">
                  <Button type="button" variant="outline" className="w-full sm:w-auto" onClick={() => setIsDialogOpen(false)}>
                    Cancel
                  </Button>
                  <Button 
                    type="submit"
                    className="w-full sm:w-auto"
                    disabled={createStudentMutation.isPending || updateStudentMutation.isPending}
                  >
                    {(createStudentMutation.isPending || updateStudentMutation.isPending) && (
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    )}
                    {editingStudent ? 'Update' : 'Add'} Student
                  </Button>
                </div>
              </form>
            </DialogContent>
          </Dialog>
            )}
        </div>
        </PageHeader>

      <div className="min-w-0">
      <DataTable
          searchPlaceholder="Search by name, admission no, or guardian name..."
          searchValue={searchTerm}
          onSearchChange={(value) => { setSearchTerm(value); setCurrentPage(1); }}
          filters={filterOptions}
          filterValues={filterValues}
          onFilterChange={handleFilterChange}
          onFilterReset={handleFilterReset}
          exportConfig={{
            filename: 'students',
            columns: exportColumns,
            fetchAllData: createExportDataFetcher(
              studentService.getStudents,
              searchTerm,
              filterValues,
              filterMappings.students,
              students
            )
          }}
          pagination={{
            currentPage,
            totalPages: pagination?.pages || 1,
            totalItems: pagination?.total || 0,
            itemsPerPage,
            onPageChange: setCurrentPage,
            onItemsPerPageChange: handleItemsPerPageChange
          }}
          data={students}
          isLoading={isLoading}
          error={error}
          emptyState={{
            icon: <UserCircle className="w-12 h-12 text-muted-foreground mx-auto mb-4" />,
            message: "No students found"
          }}
        >
          <div className="md:hidden space-y-3">
            {canUpdateStudent && students.length > 0 && (
              <div className="flex items-center gap-2 px-0.5">
                <Checkbox
                  checked={selectedStudents.length === students.length && students.length > 0}
                  onCheckedChange={handleSelectAll}
                  aria-label="Select all"
                />
                <span className="text-sm text-muted-foreground">Select all</span>
              </div>
            )}
            {students.map((student: any) => (
              <div
                key={student._id}
                className="min-w-0 rounded-lg border bg-background p-3 space-y-2.5"
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  {canUpdateStudent && (
                  <div className="pt-0.5 shrink-0">
                    <Checkbox
                      checked={selectedStudents.some(s => s._id === student._id)}
                      onCheckedChange={(checked) => handleSelectStudent(student, checked as boolean)}
                      aria-label={`Select ${student.name}`}
                    />
                  </div>
                  )}
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <p className="font-semibold text-[15px] leading-snug break-words">{student.name}</p>
                    <p className="text-sm text-muted-foreground break-words">
                      Admission No: {student.admissionNo}
                    </p>
                    <p className="text-sm text-muted-foreground break-words">
                      Class: {student.class}-{student.section}
                    </p>
                    <p className="text-sm text-muted-foreground break-words">
                      Father: {student.fatherName || student.guardianName || '—'}
                    </p>
                    <p className="text-sm text-muted-foreground break-words">
                      Phone: {student.fatherPhone || student.guardianPhone || '—'}
                    </p>
                    <p className="text-sm text-muted-foreground capitalize">
                      Gender: {student.gender || '—'}
                    </p>
                    <p className="text-sm text-muted-foreground capitalize">
                      Transport: {student.transport || '—'}
                    </p>
                    <div className="pt-0.5 flex items-center gap-1.5">
                      <span className="text-sm text-muted-foreground">Status:</span>
                      {getStudentStatusBadge(student.status)}
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-10 min-w-0"
                    onClick={() => setViewingStudent(student)}
                  >
                    View Details
                  </Button>
                  {canUpdateStudent && (
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-10 w-10 p-0 shrink-0"
                    onClick={() => handleEdit(student)}
                    aria-label={`Edit ${student.name}`}
                  >
                    <Edit className="w-4 h-4" />
                  </Button>
                  )}
                  {(canUpdateStudent || canDeleteStudent) && (
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-10 w-10 p-0 shrink-0"
                        aria-label={`More actions for ${student.name}`}
                      >
                        <MoreHorizontal className="w-4 h-4" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      {canUpdateStudent && (
                      <DropdownMenuItem onClick={() => handleTransferClick(student)}>
                        <FileText className="w-4 h-4 mr-2" /> Issue TC
                      </DropdownMenuItem>
                      )}
                      {canUpdateStudent && (student.promotionHistory || []).some((h: any) => h.status === 'promoted') && (
                        <DropdownMenuItem onClick={() => handleRevertPromotion(student)}>
                          <ArrowUpCircle className="w-4 h-4 mr-2 rotate-180" /> Revert Promotion
                        </DropdownMenuItem>
                      )}
                      {canUpdateStudent && student.status === 'active' && (
                        <DropdownMenuItem onClick={() => {
                          setSuspendTarget(student);
                          setSuspendForm({ suspensionReason: '', suspensionDate: new Date().toISOString().split('T')[0], suspensionEndDate: '' });
                          setSuspendDialogOpen(true);
                        }}>
                          <Ban className="w-4 h-4 mr-2" /> Suspend
                        </DropdownMenuItem>
                      )}
                      {canUpdateStudent && student.status === 'suspended' && (
                        <DropdownMenuItem onClick={() => handleRevokeSuspension(student)}>
                          <CheckCircle className="w-4 h-4 mr-2" /> Revoke Suspension
                        </DropdownMenuItem>
                      )}
                      {canDeleteStudent && (
                      <DropdownMenuItem
                        className="text-destructive"
                        onClick={() => handleDelete(student._id, student.name)}
                      >
                        <Trash2 className="w-4 h-4 mr-2" /> Delete
                      </DropdownMenuItem>
                      )}
                    </DropdownMenuContent>
                  </DropdownMenu>
                  )}
                </div>
              </div>
            ))}
          </div>

          <div className="hidden md:block min-w-0 overflow-x-auto">
            <table className="w-full border-collapse">
              <thead>
                <tr className="border-b bg-muted/50">
                  {canUpdateStudent && (
                  <th className="text-left p-3 font-semibold w-12">
                    <Checkbox
                      checked={selectedStudents.length === students.length && students.length > 0}
                      onCheckedChange={handleSelectAll}
                      aria-label="Select all"
                    />
                  </th>
                  )}
                  <th className="text-left p-3 font-semibold">Admission No</th>
                  <th className="text-left p-3 font-semibold">Student Name</th>
                  <th className="text-left p-3 font-semibold">Class</th>
                  <th className="text-left p-3 font-semibold">Father's Name</th>
                  <th className="text-left p-3 font-semibold">Father's Phone</th>
                  <th className="text-left p-3 font-semibold">Gender</th>
                  <th className="text-left p-3 font-semibold">Transport</th>
                  <th className="text-left p-3 font-semibold">Status</th>
                  <th className="text-right p-3 font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody>
                {students.map((student: any) => (
                  <tr
                    key={student._id}
                    className="border-b hover:bg-muted/30 cursor-pointer"
                    onClick={() => setViewingStudent(student)}
                  >
                    {canUpdateStudent && (
                    <td className="p-3" onClick={e => e.stopPropagation()}>
                      <Checkbox
                        checked={selectedStudents.some(s => s._id === student._id)}
                        onCheckedChange={(checked) => handleSelectStudent(student, checked as boolean)}
                        aria-label={`Select ${student.name}`}
                      />
                    </td>
                    )}
                    <td className="p-3">
                      <span className="text-sm text-muted-foreground">{student.admissionNo}</span>
                    </td>
                    <td className="p-3">
                      <span className="font-semibold">{student.name}</span>
                    </td>
                    <td className="p-3">
                      <span className="font-medium">{student.class}-{student.section}</span>
                    </td>
                    <td className="p-3">
                      <span className="text-sm">{student.fatherName || student.guardianName || '—'}</span>
                    </td>
                    <td className="p-3">
                      <span className="text-sm">{student.fatherPhone || student.guardianPhone || '—'}</span>
                    </td>
                    <td className="p-3">
                      <span className="text-sm capitalize">{student.gender}</span>
                    </td>
                    <td className="p-3">
                      <span className="text-sm capitalize">{student.transport}</span>
                    </td>
                    <td className="p-3">
                      {getStudentStatusBadge(student.status)}
                    </td>
                    <td className="p-3" onClick={e => e.stopPropagation()}>
                      <div className="flex gap-1 justify-end">
                        {canUpdateStudent && (
                        <Button size="sm" variant="outline" onClick={() => handleEdit(student)} aria-label={`Edit ${student.name}`}>
                          <Edit className="w-4 h-4" />
                        </Button>
                        )}
                        {(canUpdateStudent || canDeleteStudent) && (
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button size="sm" variant="outline" aria-label={`More actions for ${student.name}`}>
                              <MoreHorizontal className="w-4 h-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            {canUpdateStudent && (
                            <DropdownMenuItem onClick={() => handleTransferClick(student)}>
                              <FileText className="w-4 h-4 mr-2" /> Issue TC
                            </DropdownMenuItem>
                            )}
                            {canUpdateStudent && (student.promotionHistory || []).some((h: any) => h.status === 'promoted') && (
                              <DropdownMenuItem onClick={() => handleRevertPromotion(student)}>
                                <ArrowUpCircle className="w-4 h-4 mr-2 rotate-180" /> Revert Promotion
                              </DropdownMenuItem>
                            )}
                            {canUpdateStudent && student.status === 'active' && (
                              <DropdownMenuItem onClick={() => {
                                setSuspendTarget(student);
                                setSuspendForm({ suspensionReason: '', suspensionDate: new Date().toISOString().split('T')[0], suspensionEndDate: '' });
                                setSuspendDialogOpen(true);
                              }}>
                                <Ban className="w-4 h-4 mr-2" /> Suspend
                              </DropdownMenuItem>
                            )}
                            {canUpdateStudent && student.status === 'suspended' && (
                              <DropdownMenuItem onClick={() => handleRevokeSuspension(student)}>
                                <CheckCircle className="w-4 h-4 mr-2" /> Revoke Suspension
                              </DropdownMenuItem>
                            )}
                            {canDeleteStudent && (
                            <DropdownMenuItem
                              className="text-destructive"
                              onClick={() => handleDelete(student._id, student.name)}
                            >
                              <Trash2 className="w-4 h-4 mr-2" /> Delete
                            </DropdownMenuItem>
                            )}
                          </DropdownMenuContent>
                        </DropdownMenu>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </DataTable>
      </div>
      </div>
      <ConfirmationComponent />

      {/* Promote Students Dialog */}
      <PromoteStudentsDialog
        open={isPromoteDialogOpen}
        onOpenChange={setIsPromoteDialogOpen}
        selectedStudents={selectedStudents}
        onSuccess={refreshStudents}
        classes={classes}
        branches={branches}
        divisions={divisions}
      />

      {/* Import Students Dialog */}
      <ImportStudentsDialog
        open={isImportDialogOpen}
        onOpenChange={setIsImportDialogOpen}
        classes={classes}
        branches={branches}
        onSuccess={refreshStudents}
      />

      {/* Transfer Certificate Dialog */}
      <TransferCertificateDialog
        open={isTransferDialogOpen}
        onOpenChange={setIsTransferDialogOpen}
        student={transferStudent}
        onSuccess={refreshStudents}
      />

      {/* Suspend Student Dialog */}
      <Dialog open={suspendDialogOpen} onOpenChange={setSuspendDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Suspend Student</DialogTitle>
            <DialogDescription>
              Suspend {suspendTarget?.name} ({suspendTarget?.admissionNo})
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSuspend} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="student-suspensionReason">Suspension Reason *</Label>
              <Textarea
                id="student-suspensionReason"
                name="suspensionReason"
                autoComplete="off"
                value={suspendForm.suspensionReason}
                onChange={(e) => setSuspendForm({ ...suspendForm, suspensionReason: e.target.value })}
                placeholder="Reason for suspension"
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="student-suspensionDate">Suspension Date *</Label>
              <Input
                id="student-suspensionDate"
                name="suspensionDate"
                type="date"
                autoComplete="off"
                value={suspendForm.suspensionDate}
                onChange={(e) => setSuspendForm({ ...suspendForm, suspensionDate: e.target.value })}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="student-suspensionEndDate">End Date (Optional)</Label>
              <Input
                id="student-suspensionEndDate"
                name="suspensionEndDate"
                type="date"
                autoComplete="off"
                value={suspendForm.suspensionEndDate}
                onChange={(e) => setSuspendForm({ ...suspendForm, suspensionEndDate: e.target.value })}
              />
            </div>
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button type="button" variant="outline" className="w-full sm:w-auto" onClick={() => setSuspendDialogOpen(false)}>Cancel</Button>
              <Button type="submit" variant="destructive" className="w-full sm:w-auto">Suspend Student</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Student Detail View */}
      <Dialog open={!!viewingStudent} onOpenChange={(open) => { if (!open) setViewingStudent(null); }}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Student Details</DialogTitle>
            <DialogDescription>{viewingStudent?.admissionNo}</DialogDescription>
          </DialogHeader>
          {viewingStudent && (
            <div className="space-y-4 text-sm">
              {/* Basic Info */}
              <div>
                <h3 className="font-semibold text-base mb-2 border-b pb-1">Basic Information</h3>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div><span className="text-muted-foreground">Full Name</span><p className="font-medium">{viewingStudent.name}</p></div>
                  <div><span className="text-muted-foreground">Admission No</span><p className="font-medium">{viewingStudent.admissionNo}</p></div>
                  <div><span className="text-muted-foreground">Class</span><p className="font-medium">{viewingStudent.class}{viewingStudent.section ? ` — ${viewingStudent.section}` : ''}</p></div>
                  <div><span className="text-muted-foreground">Branch</span><p className="font-medium">{(() => { const cls = classes.find((c: any) => c._id === (viewingStudent.classId || viewingStudent.class)); return cls ? getBranchName(cls.branchId) : '—'; })()}</p></div>
                  <div><span className="text-muted-foreground">Gender</span><p className="font-medium capitalize">{viewingStudent.gender}</p></div>
                  <div><span className="text-muted-foreground">Date of Birth</span><p className="font-medium">{new Date(viewingStudent.dateOfBirth).toLocaleDateString()}</p></div>
                  <div><span className="text-muted-foreground">Date of Admission</span><p className="font-medium">{viewingStudent.dateOfAdmission ? new Date(viewingStudent.dateOfAdmission).toLocaleDateString() : '—'}</p></div>
                  <div className="col-span-1 sm:col-span-2"><span className="text-muted-foreground">Address</span><p className="font-medium">{viewingStudent.address}</p></div>
                </div>
              </div>
              {/* Father's Info */}
              <div>
                <h3 className="font-semibold text-base mb-2 border-b pb-1">Father's Information</h3>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div><span className="text-muted-foreground">Name</span><p className="font-medium">{viewingStudent.fatherName || viewingStudent.guardianName || '—'}</p></div>
                  <div><span className="text-muted-foreground">Phone</span><p className="font-medium">{viewingStudent.fatherPhone || viewingStudent.guardianPhone || '—'}</p></div>
                  <div><span className="text-muted-foreground">Email</span><p className="font-medium">{viewingStudent.fatherEmail || viewingStudent.guardianEmail || '—'}</p></div>
                  <div><span className="text-muted-foreground">Job & Company</span><p className="font-medium">{viewingStudent.fatherJobCompany || '—'}</p></div>
                </div>
              </div>
              {/* Mother's Info */}
              <div>
                <h3 className="font-semibold text-base mb-2 border-b pb-1">Mother's Information</h3>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div><span className="text-muted-foreground">Name</span><p className="font-medium">{viewingStudent.motherName || '—'}</p></div>
                  <div><span className="text-muted-foreground">Phone</span><p className="font-medium">{viewingStudent.motherPhone || '—'}</p></div>
                  <div><span className="text-muted-foreground">Email</span><p className="font-medium">{viewingStudent.motherEmail || '—'}</p></div>
                  <div><span className="text-muted-foreground">Job & Company</span><p className="font-medium">{viewingStudent.motherJobCompany || '—'}</p></div>
                </div>
              </div>
              {/* Transport & Other */}
              <div>
                <h3 className="font-semibold text-base mb-2 border-b pb-1">Other Details</h3>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div><span className="text-muted-foreground">Transport</span><p className="font-medium capitalize">{viewingStudent.transport}</p></div>
                  {viewingStudent.transportRoute && <div><span className="text-muted-foreground">Route</span><p className="font-medium">{viewingStudent.transportRoute}</p></div>}
                  <div><span className="text-muted-foreground">Status</span><p className="font-medium capitalize">{viewingStudent.status}</p></div>
                </div>
              </div>
              {/* Hostel */}
              <StudentHostelSection studentId={viewingStudent._id} />
              <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
                <Button variant="outline" className="w-full sm:w-auto" onClick={() => setViewingStudent(null)}>Close</Button>
                {canUpdateStudent && (
                <Button className="w-full sm:w-auto" onClick={() => { setViewingStudent(null); handleEdit(viewingStudent); }}>Edit Student</Button>
                )}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </AppLayout>
  );
};

export default Students;
