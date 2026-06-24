import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { AppLayout } from '@/components/layout/AppLayout';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { useConfirmation } from '@/hooks/useConfirmation';
import {
  useStaffMember,
  useSalaryHistory,
  useAddStaffDocument,
  useDeleteStaffDocument,
} from '@/hooks/useStaff';
import staffLeaveService from '@/services/staffLeaveService';
import { receiptService } from '@/services/receiptService';
import type { StaffDocumentType } from '@/services/staffService';
import {
  ArrowLeft,
  Loader2,
  FileText,
  Mail,
  Phone,
  MapPin,
  Calendar,
  Briefcase,
  Building2,
  IndianRupee,
  TrendingUp,
  CalendarOff,
  Upload,
  Trash2,
  ExternalLink,
  UserCog,
  Clock,
} from 'lucide-react';
import StaffLetterGenerator from '@/components/staff/StaffLetterGenerator';
import { useCurrency } from '@/hooks/useCurrency';

const fmtDate = (d?: string) =>
  d ? new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';

const DOC_TYPES: { value: StaffDocumentType; label: string }[] = [
  { value: 'id_proof', label: 'ID Proof' },
  { value: 'resume', label: 'Resume / CV' },
  { value: 'certificate', label: 'Certificate' },
  { value: 'qualification', label: 'Qualification' },
  { value: 'contract', label: 'Contract' },
  { value: 'offer_letter', label: 'Offer Letter' },
  { value: 'appointment_letter', label: 'Appointment Letter' },
  { value: 'other', label: 'Other' },
];

const statusColor: Record<string, string> = {
  active: 'bg-green-100 text-green-800',
  inactive: 'bg-gray-100 text-gray-800',
  terminated: 'bg-red-100 text-red-800',
  resigned: 'bg-orange-100 text-orange-800',
};

export default function StaffProfile() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { toast } = useToast();
  const { formatCurrency } = useCurrency();
  const fmtMoney = (n?: number) => (typeof n === 'number' ? formatCurrency(n) : '—');
  const { confirm, ConfirmationComponent } = useConfirmation();

  const { data: memberRes, isLoading } = useStaffMember(id);
  const member: any = memberRes?.data;

  const { data: salaryRes } = useSalaryHistory(id);
  const salary: any = salaryRes?.data;

  const addDocMutation = useAddStaffDocument();
  const deleteDocMutation = useDeleteStaffDocument();

  const [letterOpen, setLetterOpen] = useState(false);

  useEffect(() => {
    if (searchParams.get('letter') === '1') setLetterOpen(true);
  }, [searchParams]);

  // Leaves
  const [leaves, setLeaves] = useState<any[]>([]);
  const [leavesLoading, setLeavesLoading] = useState(false);
  useEffect(() => {
    if (!id) return;
    setLeavesLoading(true);
    staffLeaveService
      .getAll({ userId: id, limit: 100 } as any)
      .then((res) => setLeaves(res.data || []))
      .catch(() => setLeaves([]))
      .finally(() => setLeavesLoading(false));
  }, [id]);

  // Document dialog
  const [docOpen, setDocOpen] = useState(false);
  const [docForm, setDocForm] = useState<{ title: string; type: StaffDocumentType; url: string; note: string }>({
    title: '',
    type: 'id_proof',
    url: '',
    note: '',
  });
  const [uploading, setUploading] = useState(false);

  const handleFileUpload = async (file: File) => {
    setUploading(true);
    try {
      const res = await receiptService.uploadLogo(file, member?.branchId);
      setDocForm((f) => ({ ...f, url: res.data.cdnUrl || res.data.directUrl, title: f.title || file.name }));
      toast({ title: 'Uploaded', description: 'File uploaded. Add details and save.' });
    } catch (e: any) {
      toast({ title: 'Upload failed', description: e.message || 'Only image files are supported.', variant: 'destructive' });
    } finally {
      setUploading(false);
    }
  };

  const handleAddDoc = async () => {
    if (!docForm.title.trim() || !docForm.url.trim()) {
      toast({ title: 'Missing details', description: 'Title and file/URL are required.', variant: 'destructive' });
      return;
    }
    await addDocMutation.mutateAsync({ id, data: docForm });
    setDocOpen(false);
    setDocForm({ title: '', type: 'id_proof', url: '', note: '' });
  };

  const handleDeleteDoc = (docId: string, title: string) => {
    confirm(
      { title: 'Delete Document', description: `Delete "${title}"?`, confirmText: 'Delete', variant: 'destructive' },
      () => deleteDocMutation.mutate({ id, docId })
    );
  };

  // Timeline assembled client-side
  const timeline = useMemo(() => {
    if (!member) return [] as { date: string; title: string; desc: string; icon: 'join' | 'salary' | 'sep' }[];
    const items: { date: string; title: string; desc: string; icon: 'join' | 'salary' | 'sep' }[] = [];
    items.push({
      date: member.dateOfJoining,
      title: 'Joined the institution',
      desc: `Appointed as ${member.designation} in ${member.department}`,
      icon: 'join',
    });
    (member.salaryHistory || []).forEach((h: any) => {
      items.push({
        date: h.effectiveDate,
        title: 'Salary revision',
        desc: `${fmtMoney(h.previousSalary)} → ${fmtMoney(h.newSalary)}${h.reason ? ` · ${h.reason}` : ''}`,
        icon: 'salary',
      });
    });
    if (member.separationDate) {
      items.push({
        date: member.separationDate,
        title: member.separationType === 'resigned' ? 'Resigned' : 'Terminated',
        desc: member.separationReason || '',
        icon: 'sep',
      });
    }
    return items.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [member, formatCurrency]);

  if (isLoading) {
    return (
      <AppLayout>
        <div className="flex items-center justify-center h-64">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      </AppLayout>
    );
  }

  if (!member) {
    return (
      <AppLayout>
        <div className="flex flex-col items-center justify-center h-64 gap-4">
          <p className="text-muted-foreground">Staff member not found.</p>
          <Button onClick={() => navigate('/staff')}>
            <ArrowLeft className="h-4 w-4 mr-2" /> Back to Staff
          </Button>
        </div>
      </AppLayout>
    );
  }

  const initials = (member.name || '?')
    .split(' ')
    .map((w: string) => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  const InfoRow = ({ icon: Icon, label, value }: { icon: any; label: string; value: React.ReactNode }) => (
    <div className="flex items-start gap-3 py-2">
      <Icon className="h-4 w-4 mt-0.5 text-muted-foreground shrink-0" />
      <div className="min-w-0">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="text-sm font-medium break-words">{value || '—'}</p>
      </div>
    </div>
  );

  return (
    <AppLayout>
      <div className="space-y-6">
        {/* Header card */}
        <div className="flex items-center justify-between">
          <Button variant="ghost" size="sm" onClick={() => navigate('/staff')}>
            <ArrowLeft className="h-4 w-4 mr-2" /> Back
          </Button>
          <Button onClick={() => setLetterOpen(true)}>
            <FileText className="h-4 w-4 mr-2" /> Generate Letter
          </Button>
        </div>

        <Card>
          <CardContent className="p-6 flex flex-col sm:flex-row sm:items-center gap-4">
            <Avatar className="h-20 w-20">
              <AvatarFallback className="text-xl bg-primary/10 text-primary">{initials}</AvatarFallback>
            </Avatar>
            <div className="flex-1">
              <div className="flex items-center gap-3 flex-wrap">
                <h2 className="text-2xl font-bold">{member.name}</h2>
                <Badge className={statusColor[member.status] || ''} variant="secondary">
                  {member.status}
                </Badge>
              </div>
              <p className="text-muted-foreground">
                {member.designation} · {member.department}
              </p>
              <p className="text-sm text-muted-foreground mt-1">
                Employee ID: <span className="font-medium">{member.employeeId}</span>
              </p>
            </div>
            <div className="text-right">
              <p className="text-xs text-muted-foreground">Current Salary</p>
              <p className="text-2xl font-bold text-primary">{fmtMoney(member.salary)}</p>
              <p className="text-xs text-muted-foreground">/ month</p>
            </div>
          </CardContent>
        </Card>

        <Tabs defaultValue="overview">
          <TabsList className="flex-wrap h-auto">
            <TabsTrigger value="overview">Overview</TabsTrigger>
            <TabsTrigger value="timeline">Timeline</TabsTrigger>
            <TabsTrigger value="salary">Salary History</TabsTrigger>
            <TabsTrigger value="leaves">Leaves</TabsTrigger>
            <TabsTrigger value="documents">Documents</TabsTrigger>
          </TabsList>

          {/* OVERVIEW */}
          <TabsContent value="overview">
            <div className="grid gap-4 md:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle className="text-base flex items-center gap-2">
                    <UserCog className="h-4 w-4" /> Employment
                  </CardTitle>
                </CardHeader>
                <CardContent className="pt-0 divide-y">
                  <InfoRow icon={Briefcase} label="Designation" value={member.designation} />
                  <InfoRow icon={Building2} label="Department" value={member.department} />
                  <InfoRow icon={UserCog} label="Category" value={member.category} />
                  <InfoRow icon={Calendar} label="Date of Joining" value={fmtDate(member.dateOfJoining)} />
                  <InfoRow icon={IndianRupee} label="Monthly Salary" value={fmtMoney(member.salary)} />
                </CardContent>
              </Card>
              <Card>
                <CardHeader>
                  <CardTitle className="text-base flex items-center gap-2">
                    <Phone className="h-4 w-4" /> Contact
                  </CardTitle>
                </CardHeader>
                <CardContent className="pt-0 divide-y">
                  <InfoRow icon={Phone} label="Phone" value={member.phone} />
                  <InfoRow icon={Mail} label="Email" value={member.email} />
                  <InfoRow icon={MapPin} label="Address" value={member.address} />
                  {member.separationDate && (
                    <>
                      <InfoRow icon={CalendarOff} label="Separation Type" value={member.separationType} />
                      <InfoRow icon={Calendar} label="Last Working Date" value={fmtDate(member.lastWorkingDate)} />
                    </>
                  )}
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          {/* TIMELINE */}
          <TabsContent value="timeline">
            <Card>
              <CardContent className="p-6">
                {timeline.length === 0 ? (
                  <p className="text-muted-foreground text-sm">No events yet.</p>
                ) : (
                  <div className="relative pl-6 space-y-6">
                    <div className="absolute left-2 top-1 bottom-1 w-px bg-border" />
                    {timeline.map((ev, i) => (
                      <div key={i} className="relative">
                        <div className="absolute -left-[18px] top-1 h-3 w-3 rounded-full bg-primary ring-4 ring-background" />
                        <p className="text-xs text-muted-foreground">{fmtDate(ev.date)}</p>
                        <p className="font-medium">{ev.title}</p>
                        {ev.desc && <p className="text-sm text-muted-foreground">{ev.desc}</p>}
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* SALARY HISTORY */}
          <TabsContent value="salary">
            <Card>
              <CardHeader>
                <CardTitle className="text-base flex items-center gap-2">
                  <TrendingUp className="h-4 w-4" /> Salary History
                </CardTitle>
              </CardHeader>
              <CardContent>
                {!salary || (salary.history || []).length === 0 ? (
                  <p className="text-muted-foreground text-sm">No salary revisions recorded.</p>
                ) : (
                  <div className="space-y-3">
                    {(salary.history || []).map((h: any, i: number) => (
                      <div key={i} className="flex items-center justify-between border rounded-lg p-3">
                        <div>
                          <p className="font-medium">
                            {fmtMoney(h.previousSalary)} → {fmtMoney(h.newSalary)}
                          </p>
                          <p className="text-sm text-muted-foreground">{h.reason}</p>
                          {h.incrementedBy && (
                            <p className="text-xs text-muted-foreground">by {h.incrementedBy}</p>
                          )}
                        </div>
                        <Badge variant="outline">{fmtDate(h.effectiveDate)}</Badge>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* LEAVES */}
          <TabsContent value="leaves">
            <Card>
              <CardHeader>
                <CardTitle className="text-base flex items-center gap-2">
                  <Clock className="h-4 w-4" /> Leave Records
                </CardTitle>
              </CardHeader>
              <CardContent>
                {leavesLoading ? (
                  <div className="flex justify-center py-6">
                    <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
                  </div>
                ) : leaves.length === 0 ? (
                  <p className="text-muted-foreground text-sm">No leave records found.</p>
                ) : (
                  <div className="space-y-3">
                    {leaves.map((lv) => (
                      <div key={lv._id} className="flex items-center justify-between border rounded-lg p-3">
                        <div>
                          <p className="font-medium capitalize">{lv.leaveType} leave</p>
                          <p className="text-sm text-muted-foreground">
                            {fmtDate(lv.fromDate)} – {fmtDate(lv.toDate)}
                          </p>
                          <p className="text-sm text-muted-foreground">{lv.reason}</p>
                        </div>
                        <Badge
                          className={
                            lv.status === 'approved'
                              ? 'bg-green-100 text-green-800'
                              : lv.status === 'rejected'
                              ? 'bg-red-100 text-red-800'
                              : 'bg-yellow-100 text-yellow-800'
                          }
                          variant="secondary"
                        >
                          {lv.status}
                        </Badge>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* DOCUMENTS */}
          <TabsContent value="documents">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle className="text-base flex items-center gap-2">
                  <FileText className="h-4 w-4" /> Documents
                </CardTitle>
                <Button size="sm" onClick={() => setDocOpen(true)}>
                  <Upload className="h-4 w-4 mr-2" /> Add Document
                </Button>
              </CardHeader>
              <CardContent>
                {(member.documents || []).length === 0 ? (
                  <p className="text-muted-foreground text-sm">No documents uploaded.</p>
                ) : (
                  <div className="grid gap-3 sm:grid-cols-2">
                    {(member.documents || []).map((doc: any) => (
                      <div key={doc._id} className="border rounded-lg p-3 flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="font-medium truncate">{doc.title}</p>
                          <p className="text-xs text-muted-foreground capitalize">
                            {DOC_TYPES.find((t) => t.value === doc.type)?.label || doc.type}
                          </p>
                          {doc.note && <p className="text-xs text-muted-foreground mt-1">{doc.note}</p>}
                          <p className="text-xs text-muted-foreground mt-1">{fmtDate(doc.uploadedAt)}</p>
                        </div>
                        <div className="flex flex-col gap-1 shrink-0">
                          <Button asChild size="icon" variant="ghost" className="h-8 w-8">
                            <a href={doc.url} target="_blank" rel="noopener noreferrer">
                              <ExternalLink className="h-4 w-4" />
                            </a>
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-8 w-8 text-destructive"
                            onClick={() => handleDeleteDoc(doc._id, doc.title)}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>

      {/* Add Document dialog */}
      <Dialog open={docOpen} onOpenChange={setDocOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add Document</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label>Title *</Label>
              <Input
                value={docForm.title}
                onChange={(e) => setDocForm((f) => ({ ...f, title: e.target.value }))}
                placeholder="e.g. Aadhaar Card"
              />
            </div>
            <div>
              <Label>Type</Label>
              <Select value={docForm.type} onValueChange={(v) => setDocForm((f) => ({ ...f, type: v as StaffDocumentType }))}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {DOC_TYPES.map((t) => (
                    <SelectItem key={t.value} value={t.value}>
                      {t.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Upload image file</Label>
              <Input
                type="file"
                accept="image/*"
                disabled={uploading}
                onChange={(e) => e.target.files?.[0] && handleFileUpload(e.target.files[0])}
              />
              {uploading && (
                <p className="text-xs text-muted-foreground mt-1 flex items-center gap-1">
                  <Loader2 className="h-3 w-3 animate-spin" /> Uploading…
                </p>
              )}
            </div>
            <div>
              <Label>or File URL</Label>
              <Input
                value={docForm.url}
                onChange={(e) => setDocForm((f) => ({ ...f, url: e.target.value }))}
                placeholder="https://…"
              />
            </div>
            <div>
              <Label>Note (optional)</Label>
              <Textarea
                rows={2}
                value={docForm.note}
                onChange={(e) => setDocForm((f) => ({ ...f, note: e.target.value }))}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDocOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleAddDoc} disabled={addDocMutation.isPending || uploading}>
              {addDocMutation.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              Add
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <StaffLetterGenerator staffId={id} open={letterOpen} onOpenChange={setLetterOpen} />
      <ConfirmationComponent />
    </AppLayout>
  );
}
