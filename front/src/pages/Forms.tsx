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
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import {
  Loader2, Plus, Trash2, Pencil, Inbox, Copy, ArrowUp, ArrowDown, ExternalLink, GripVertical,
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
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
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { selectedBranchId } = useBranchContext();
  const [open, setOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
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
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['forms'] });
      toast({ title: editId ? 'Form updated' : 'Form created' });
      setOpen(false);
    },
    onError: (e: any) => toast({ title: 'Error', description: e?.response?.data?.message || 'Failed to save', variant: 'destructive' }),
  });

  const del = useMutation({
    mutationFn: (id: string) => formService.removeForm(id),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['forms'] }); toast({ title: 'Form deleted' }); },
    onError: (e: any) => toast({ title: 'Error', description: e?.response?.data?.message || 'Failed', variant: 'destructive' }),
  });

  const openCreate = () => { setEditId(null); setForm(emptyForm); setFields([]); setOpen(true); };
  const openEdit = (f: CustomForm) => {
    setEditId(f._id);
    setForm({ ...f });
    setFields((f.fields || []).map((fl) => ({ ...fl, options: fl.options || [] })));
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

  const submit = () => {
    if (!form.title?.trim()) { toast({ title: 'Form title is required', variant: 'destructive' }); return; }
    for (const f of fields) {
      if (!f.label?.trim()) { toast({ title: 'Every field needs a label', variant: 'destructive' }); return; }
    }
    const payload: Partial<CustomForm> = {
      ...form,
      fields: fields.map((f, i) => ({
        ...f,
        order: i,
        options: HAS_OPTIONS.includes(f.type) ? (f.options || []).filter((o) => o.label) : [],
      })),
    };
    upsert.mutate(payload);
  };

  const copyLink = (f: CustomForm) => {
    const url = f.publicUrl && f.publicUrl.startsWith('http')
      ? f.publicUrl
      : `${window.location.origin}/forms/${f.slug}`;
    navigator.clipboard?.writeText(url);
    toast({ title: 'Public link copied', description: url });
  };

  return (
    <AppLayout>
      <div className="font-inter space-y-4">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground">Forms & Leads</h1>
            <p className="text-sm text-muted-foreground">
              Build public enquiry / application forms, collect responses and convert them into leads & admissions.
            </p>
          </div>
          <Button onClick={openCreate}><Plus className="h-4 w-4 mr-1" /> New Form</Button>
        </div>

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
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Form</TableHead>
                    <TableHead>Purpose</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-center">Fields</TableHead>
                    <TableHead className="text-center">Responses</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((f) => (
                    <TableRow key={f._id}>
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
                          <Button size="icon" variant="ghost" title="Copy public link" onClick={() => copyLink(f)}><Copy className="h-4 w-4" /></Button>
                          {f.status === 'published' && (
                            <Button size="icon" variant="ghost" title="Open public form" asChild>
                              <a href={`${window.location.origin}/forms/${f.slug}`} target="_blank" rel="noreferrer"><ExternalLink className="h-4 w-4" /></a>
                            </Button>
                          )}
                          <Button size="icon" variant="ghost" title="View responses" onClick={() => navigate(`/forms/${f._id}/responses`)}><Inbox className="h-4 w-4" /></Button>
                          <Button size="icon" variant="ghost" title="Edit" onClick={() => openEdit(f)}><Pencil className="h-4 w-4" /></Button>
                          <Button size="icon" variant="ghost" title="Delete" onClick={() => { if (confirm('Delete this form and all its responses?')) del.mutate(f._id); }}><Trash2 className="h-4 w-4 text-red-500" /></Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Builder dialog */}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle>{editId ? 'Edit form' : 'New form'}</DialogTitle></DialogHeader>
          <Tabs defaultValue="fields">
            <TabsList>
              <TabsTrigger value="fields">Fields ({fields.length})</TabsTrigger>
              <TabsTrigger value="settings">Settings</TabsTrigger>
            </TabsList>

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

            <TabsContent value="settings" className="space-y-3 pt-2">
              <div>
                <Label>Title *</Label>
                <Input value={form.title || ''} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="e.g. Admission Enquiry 2026" />
              </div>
              <div>
                <Label>Description</Label>
                <Textarea rows={2} value={form.description || ''} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Short intro shown above the form." />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <Label>Purpose</Label>
                  <Select value={form.purpose} onValueChange={(v) => setForm({ ...form, purpose: v as any })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>{PURPOSES.map((p) => <SelectItem key={p} value={p} className="capitalize">{p}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                <div>
                  <Label>Status</Label>
                  <Select value={form.status} onValueChange={(v) => setForm({ ...form, status: v as any })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>{STATUSES.map((s) => <SelectItem key={s} value={s} className="capitalize">{s}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
              </div>
              {editId && form.slug && (
                <div>
                  <Label>Public link</Label>
                  <div className="flex items-center gap-2">
                    <Input readOnly value={`${window.location.origin}/forms/${form.slug}`} className="text-xs" />
                    <Button type="button" variant="outline" size="icon" onClick={() => { navigator.clipboard?.writeText(`${window.location.origin}/forms/${form.slug}`); toast({ title: 'Copied' }); }}><Copy className="h-4 w-4" /></Button>
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">Publish the form (Status = published) so it is reachable on your website domain.</p>
                </div>
              )}
              <div>
                <Label>Submit button text</Label>
                <Input value={form.submitButtonText || ''} onChange={(e) => setForm({ ...form, submitButtonText: e.target.value })} placeholder="Submit" />
              </div>
              <div>
                <Label>Success message</Label>
                <Textarea rows={2} value={form.successMessage || ''} onChange={(e) => setForm({ ...form, successMessage: e.target.value })} />
              </div>
              <div>
                <Label>Notify email (optional)</Label>
                <Input value={form.notifyEmail || ''} onChange={(e) => setForm({ ...form, notifyEmail: e.target.value })} placeholder="admissions@school.com" />
              </div>
            </TabsContent>
          </Tabs>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={submit} disabled={upsert.isPending}>
              {upsert.isPending && <Loader2 className="h-4 w-4 mr-1 animate-spin" />}
              {editId ? 'Save changes' : 'Create form'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AppLayout>
  );
}
