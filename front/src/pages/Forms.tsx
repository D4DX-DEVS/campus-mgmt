import { useState } from 'react';
import { AppLayout } from '@/components/layout/AppLayout';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Checkbox } from '@/components/ui/checkbox';
import { BulkActionBar } from '@/components/ui/bulk-action-bar';
import { useRowSelection } from '@/hooks/useRowSelection';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import {
  Loader2, Plus, Trash2, Pencil, Inbox, Copy, ArrowUp, ArrowDown, ExternalLink, GripVertical,
} from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { useToast } from '@/hooks/use-toast';
import { useConfirmation } from '@/hooks/useConfirmation';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { formService, CustomForm, FormField, FormFieldType } from '@/services/formService';
import { useBranchContext } from '@/contexts/BranchContext';

const PURPOSES = ['admission', 'enquiry', 'vacancy', 'event', 'general'];
const STATUSES = ['draft', 'published', 'closed'];
const FIELD_TYPES: { value: FormFieldType; label: string }[] = [
  { value: 'text', label: 'Text' },
  { value: 'textarea', label: 'Paragraph text' },
  { value: 'email', label: 'Email' },
  { value: 'phone', label: 'Phone' },
  { value: 'number', label: 'Number' },
  { value: 'date', label: 'Date' },
  { value: 'select', label: 'Dropdown' },
  { value: 'radio', label: 'Radio (single choice)' },
  { value: 'checkbox', label: 'Checkboxes (multiple)' },
  { value: 'heading', label: 'Section heading' },
  { value: 'paragraph', label: 'Description text' },
];
const HAS_OPTIONS: FormFieldType[] = ['select', 'radio', 'checkbox'];

const statusColors: Record<string, string> = {
  draft: 'bg-gray-100 text-gray-600',
  published: 'bg-green-50 text-green-700',
  closed: 'bg-red-50 text-red-700',
};

const emptyForm: Partial<CustomForm> = {
  title: '', description: '', purpose: 'enquiry', status: 'draft',
  submitButtonText: 'Submit', successMessage: 'Thank you! Your response has been recorded.',
  fields: [],
};

function newField(): FormField {
  return { label: '', type: 'text', required: false, placeholder: '', helpText: '', options: [] };
}

export default function Forms() {
  const { toast } = useToast();
  const { confirm, ConfirmationComponent } = useConfirmation();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { selectedBranchId } = useBranchContext();
  const [open, setOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [tab, setTab] = useState('details');
  const [form, setForm] = useState<Partial<CustomForm>>(emptyForm);
  const [fields, setFields] = useState<FormField[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['forms', search, statusFilter, selectedBranchId],
    queryFn: () => formService.getForms({ search: search || undefined, status: statusFilter || undefined, limit: 100 }),
  });
  const rows: CustomForm[] = data?.data || [];

  const upsert = useMutation({
    mutationFn: (payload: Partial<CustomForm>) =>
      editId ? formService.updateForm(editId, payload) : formService.createForm(payload),
    onSuccess: (res: any) => {
      queryClient.invalidateQueries({ queryKey: ['forms'] });
      if (!editId) {
        // Form just created from step 1 — stay open and move to the fields step.
        const created = res?.data;
        if (created?._id) {
          setEditId(created._id);
          setForm((prev) => ({ ...prev, ...created }));
        }
        setTab('fields');
        toast({ title: 'Form created', description: 'Now add the fields people should fill in.' });
      } else {
        toast({ title: 'Form updated' });
        setOpen(false);
      }
    },
    onError: (e: any) => toast({ title: 'Error', description: e?.response?.data?.message || 'Failed to save', variant: 'destructive' }),
  });

  const del = useMutation({
    mutationFn: (id: string) => formService.removeForm(id),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['forms'] }); toast({ title: 'Form deleted' }); },
    onError: (e: any) => toast({ title: 'Error', description: e?.response?.data?.message || 'Failed', variant: 'destructive' }),
  });

  const openCreate = () => { setEditId(null); setForm(emptyForm); setFields([]); setTab('details'); setOpen(true); };
  const openEdit = (f: CustomForm) => {
    setEditId(f._id);
    setForm({ ...f });
    setFields((f.fields || []).map((fl) => ({ ...fl, options: fl.options || [] })));
    setTab('details');
    setOpen(true);
  };

  const addField = () => setFields((prev) => [...prev, newField()]);
  const updateField = (idx: number, patch: Partial<FormField>) =>
    setFields((prev) => prev.map((f, i) => (i === idx ? { ...f, ...patch } : f)));
  const removeField = (idx: number) => setFields((prev) => prev.filter((_, i) => i !== idx));
  const moveField = (idx: number, dir: -1 | 1) =>
    setFields((prev) => {
      const next = [...prev];
      const j = idx + dir;
      if (j < 0 || j >= next.length) return prev;
      [next[idx], next[j]] = [next[j], next[idx]];
      return next;
    });

  // Step 1 — create the form with its basic details only; fields come next.
  // API validation rejects unknown keys, so send only the editable ones.
  const toPayload = (withFields: boolean): Partial<CustomForm> => ({
    title: form.title,
    description: form.description || '',
    purpose: form.purpose,
    status: form.status,
    submitButtonText: form.submitButtonText || '',
    successMessage: form.successMessage || '',
    notifyEmail: form.notifyEmail || '',
    fields: withFields
      ? fields.map((f, i) => ({
          key: f.key || '',
          label: f.label,
          type: f.type,
          required: !!f.required,
          placeholder: f.placeholder || '',
          helpText: f.helpText || '',
          options: HAS_OPTIONS.includes(f.type) ? (f.options || []).filter((o) => o.label) : [],
          order: i,
        }))
      : [],
  });

  const createForm = () => {
    if (!form.title?.trim()) { toast({ title: 'Form title is required', variant: 'destructive' }); return; }
    upsert.mutate(toPayload(false));
  };

  const saveAll = () => {
    if (!form.title?.trim()) { toast({ title: 'Form title is required', variant: 'destructive' }); setTab('details'); return; }
    for (const f of fields) {
      if (!f.label?.trim()) { toast({ title: 'Every field needs a label', variant: 'destructive' }); setTab('fields'); return; }
    }
    upsert.mutate(toPayload(true));
  };

  const publicLink = form.slug
    ? (form.publicUrl && form.publicUrl.startsWith('http') ? form.publicUrl : `${window.location.origin}/forms/${form.slug}`)
    : '';

  const copyLink = (f: CustomForm) => {
    const url = f.publicUrl && f.publicUrl.startsWith('http')
      ? f.publicUrl
      : `${window.location.origin}/forms/${f.slug}`;
    navigator.clipboard?.writeText(url);
    toast({ title: 'Public link copied', description: url });
  };

  const selection = useRowSelection<any>((x: any) => x._id);
  const handleBulkDelete = async () => {
    for (const id of selection.selectedKeys) { await del.mutateAsync(id); }
    selection.clear();
  };

  return (
    <AppLayout>
      <div className="font-inter space-y-6">
        <PageHeader title="Forms & Leads" subtitle="Build public enquiry / application forms, collect responses and convert them into leads & admissions." icon={Inbox}>
          <Button onClick={openCreate}><Plus className="h-4 w-4 mr-1" /> New Form</Button>
        </PageHeader>

        <div className="flex flex-wrap gap-2 items-center">
          <Input placeholder="Search forms…" value={search} onChange={(e) => setSearch(e.target.value)} className="max-w-xs" />
          <Select value={statusFilter || 'all'} onValueChange={(v) => setStatusFilter(v === 'all' ? '' : v)}>
            <SelectTrigger className="w-40"><SelectValue placeholder="All statuses" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All statuses</SelectItem>
              {STATUSES.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>

        <Card>
          <CardContent className="p-0">
            {isLoading ? (
              <div className="flex justify-center py-10"><Loader2 className="h-6 w-6 animate-spin" /></div>
            ) : rows.length === 0 ? (
              <div className="text-center py-10 text-muted-foreground text-sm">No forms yet. Create your first enquiry form.</div>
            ) : (
              <><BulkActionBar count={selection.count} onClear={selection.clear}><Button size="sm" variant="destructive" className="h-7 gap-1" onClick={handleBulkDelete}><Trash2 className="h-3.5 w-3.5" /> Delete</Button></BulkActionBar>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-10"><Checkbox checked={selection.allSelected(rows)} onCheckedChange={() => selection.toggleAll(rows)} aria-label="Select all" /></TableHead><TableHead>Form</TableHead>
                    <TableHead>Purpose</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-center">Fields</TableHead>
                    <TableHead className="text-center">Responses</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((f) => (
                    <TableRow key={f._id}><TableCell className="w-10" onClick={e => e.stopPropagation()}><Checkbox checked={selection.isSelected(f)} onCheckedChange={() => selection.toggle(f)} aria-label="Select row" /></TableCell>
                      <TableCell>
                        <div className="font-medium">{f.title}</div>
                        <div className="text-xs text-muted-foreground">/forms/{f.slug}</div>
                      </TableCell>
                      <TableCell><Badge variant="outline" className="capitalize">{f.purpose}</Badge></TableCell>
                      <TableCell><Badge variant="outline" className={`capitalize ${statusColors[f.status]}`}>{f.status}</Badge></TableCell>
                      <TableCell className="text-center">{f.fields?.length || 0}</TableCell>
                      <TableCell className="text-center">{f.responseCount || 0}</TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-1">
                          <Button size="icon" variant="ghost" title="Copy public link" aria-label="Copy public link" onClick={() => copyLink(f)}><Copy className="h-4 w-4" /></Button>
                          {f.status === 'published' && (
                            <Button size="icon" variant="ghost" title="Open public form" aria-label="Open public form" asChild>
                              <a href={`${window.location.origin}/forms/${f.slug}`} target="_blank" rel="noreferrer"><ExternalLink className="h-4 w-4" /></a>
                            </Button>
                          )}
                          <Button size="icon" variant="ghost" title="View responses" aria-label="View responses" onClick={() => navigate(`/forms/${f._id}/responses`)}><Inbox className="h-4 w-4" /></Button>
                          <Button size="icon" variant="ghost" title="Edit" aria-label="Edit form" onClick={() => openEdit(f)}><Pencil className="h-4 w-4" /></Button>
                          <Button size="icon" variant="ghost" title="Delete" aria-label="Delete form" onClick={() => confirm({ title: 'Delete form', description: `Delete "${f.title}" and all ${f.responseCount || 0} of its responses? This cannot be undone.`, confirmText: 'Delete', variant: 'destructive' }, () => del.mutate(f._id))}><Trash2 className="h-4 w-4 text-red-500" /></Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table></>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Builder dialog */}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle>{editId ? 'Edit form' : 'New form'}</DialogTitle></DialogHeader>
          <Tabs value={tab} onValueChange={setTab}>
            <TabsList className="w-full">
              <TabsTrigger value="details" className="flex-1">1. Details</TabsTrigger>
              <TabsTrigger value="fields" className="flex-1" disabled={!editId}>2. Fields{editId ? ` (${fields.length})` : ''}</TabsTrigger>
              <TabsTrigger value="share" className="flex-1" disabled={!editId}>3. Publish & share</TabsTrigger>
            </TabsList>

            <TabsContent value="details" className="space-y-3 pt-2">
              {!editId && (
                <p className="text-sm text-muted-foreground">
                  Start with the basics. After creating the form you can add fields and publish it.
                </p>
              )}
              <div>
                <Label>Title *</Label>
                <Input value={form.title || ''} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="e.g. Admission Enquiry 2026" />
              </div>
              <div>
                <Label>Description</Label>
                <Textarea rows={2} value={form.description || ''} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Short intro shown above the form." />
              </div>
              <div>
                <Label>Purpose</Label>
                <Select value={form.purpose} onValueChange={(v) => setForm({ ...form, purpose: v as any })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>{PURPOSES.map((p) => <SelectItem key={p} value={p} className="capitalize">{p}</SelectItem>)}</SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground mt-1">Used to organise responses — e.g. admission enquiries can be converted into admissions.</p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <Label>Submit button text</Label>
                  <Input value={form.submitButtonText || ''} onChange={(e) => setForm({ ...form, submitButtonText: e.target.value })} placeholder="Submit" />
                </div>
                <div>
                  <Label>Notify email (optional)</Label>
                  <Input value={form.notifyEmail || ''} onChange={(e) => setForm({ ...form, notifyEmail: e.target.value })} placeholder="admissions@school.com" />
                </div>
              </div>
              <div>
                <Label>Success message</Label>
                <Textarea rows={2} value={form.successMessage || ''} onChange={(e) => setForm({ ...form, successMessage: e.target.value })} placeholder="Shown to the person after they submit." />
              </div>
            </TabsContent>

            <TabsContent value="fields" className="space-y-3 pt-2">
              {fields.length === 0 && (
                <div className="text-sm text-muted-foreground text-center py-6 border rounded-md border-dashed">
                  No fields yet. Add text boxes, dropdowns, radio buttons, checkboxes, dates and more.
                </div>
              )}
              {fields.map((f, idx) => (
                <div key={idx} className="rounded-lg border p-3 space-y-2 bg-muted/30">
                  <div className="flex items-center gap-2">
                    <GripVertical className="h-4 w-4 text-muted-foreground shrink-0" />
                    <Input
                      placeholder="Field label / question"
                      value={f.label}
                      onChange={(e) => updateField(idx, { label: e.target.value })}
                      className="flex-1"
                    />
                    <Select value={f.type} onValueChange={(v) => updateField(idx, { type: v as FormFieldType })}>
                      <SelectTrigger className="w-44 shrink-0"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {FIELD_TYPES.map((t) => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}
                      </SelectContent>
                    </Select>
                    <Button size="icon" variant="ghost" onClick={() => moveField(idx, -1)} disabled={idx === 0}><ArrowUp className="h-4 w-4" /></Button>
                    <Button size="icon" variant="ghost" onClick={() => moveField(idx, 1)} disabled={idx === fields.length - 1}><ArrowDown className="h-4 w-4" /></Button>
                    <Button size="icon" variant="ghost" onClick={() => removeField(idx)}><Trash2 className="h-4 w-4 text-red-500" /></Button>
                  </div>

                  {f.type !== 'heading' && f.type !== 'paragraph' && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pl-6">
                      <Input placeholder="Placeholder (optional)" value={f.placeholder || ''} onChange={(e) => updateField(idx, { placeholder: e.target.value })} />
                      <Input placeholder="Help text (optional)" value={f.helpText || ''} onChange={(e) => updateField(idx, { helpText: e.target.value })} />
                    </div>
                  )}

                  {HAS_OPTIONS.includes(f.type) && (
                    <div className="pl-6">
                      <Label className="text-xs text-muted-foreground">Options (one per line)</Label>
                      <Textarea
                        rows={3}
                        placeholder={'Option 1\nOption 2\nOption 3'}
                        value={(f.options || []).map((o) => o.label).join('\n')}
                        onChange={(e) => updateField(idx, {
                          options: e.target.value.split('\n').map((line) => line.trim()).filter(Boolean).map((label) => ({ label, value: label })),
                        })}
                      />
                    </div>
                  )}

                  {f.type !== 'heading' && f.type !== 'paragraph' && (
                    <div className="flex items-center gap-2 pl-6">
                      <Switch checked={!!f.required} onCheckedChange={(v) => updateField(idx, { required: v })} />
                      <span className="text-sm text-muted-foreground">Required</span>
                    </div>
                  )}
                </div>
              ))}
              <Button variant="outline" onClick={addField} className="w-full"><Plus className="h-4 w-4 mr-1" /> Add field</Button>
            </TabsContent>

            <TabsContent value="share" className="space-y-4 pt-2">
              <div>
                <Label>Status</Label>
                <Select value={form.status} onValueChange={(v) => setForm({ ...form, status: v as any })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>{STATUSES.map((s) => <SelectItem key={s} value={s} className="capitalize">{s}</SelectItem>)}</SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground mt-1">
                  Only <span className="font-medium">published</span> forms are reachable on the public link. Use <span className="font-medium">closed</span> to stop accepting responses.
                </p>
              </div>
              {publicLink && (
                <div>
                  <Label>Public link</Label>
                  <div className="flex items-center gap-2">
                    <Input readOnly value={publicLink} className="text-xs" />
                    <Button type="button" variant="outline" size="icon" title="Copy link" onClick={() => { navigator.clipboard?.writeText(publicLink); toast({ title: 'Public link copied' }); }}><Copy className="h-4 w-4" /></Button>
                    <Button type="button" variant="outline" size="icon" title="Open public form" asChild>
                      <a href={publicLink} target="_blank" rel="noreferrer"><ExternalLink className="h-4 w-4" /></a>
                    </Button>
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">Share this link on your website, WhatsApp or social media to collect responses.</p>
                </div>
              )}
              <div className="rounded-lg border p-3 flex items-center justify-between">
                <div>
                  <div className="text-sm font-medium">Responses</div>
                  <div className="text-xs text-muted-foreground">{form.responseCount || 0} received so far</div>
                </div>
                <Button type="button" variant="outline" size="sm" onClick={() => { setOpen(false); navigate(`/forms/${editId}/responses`); }}>
                  <Inbox className="h-4 w-4 mr-1" /> View responses
                </Button>
              </div>
            </TabsContent>
          </Tabs>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>{editId ? 'Close' : 'Cancel'}</Button>
            {!editId ? (
              <Button onClick={createForm} disabled={upsert.isPending}>
                {upsert.isPending && <Loader2 className="h-4 w-4 mr-1 animate-spin" />}
                Create form & add fields
              </Button>
            ) : (
              <>
                {tab !== 'share' && (
                  <Button variant="secondary" onClick={() => setTab(tab === 'details' ? 'fields' : 'share')}>Next</Button>
                )}
                <Button onClick={saveAll} disabled={upsert.isPending}>
                  {upsert.isPending && <Loader2 className="h-4 w-4 mr-1 animate-spin" />}
                  Save changes
                </Button>
              </>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <ConfirmationComponent />
    </AppLayout>
  );
}
