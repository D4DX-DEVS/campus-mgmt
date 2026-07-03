import { useRef, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Loader2, Eye, RotateCcw, Save, Plus, Trash2, FileText } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useConfirmation } from '@/hooks/useConfirmation';
import { communicationService, CommunicationTemplate, TemplatePurpose } from '@/services/operationsService';

const PURPOSE_LABELS: Record<string, string> = {
  appreciation: 'Appreciation',
  warning: 'Warning',
  fee_reminder: 'Fee Reminder',
  absence: 'Absence',
  general: 'General',
  custom: 'Custom',
};

/**
 * Communication → Templates: standard letter templates (appreciation, warning,
 * fee reminder, absence, general) plus org-defined custom ones. Bodies use
 * {{variable}} placeholders that are filled per student at send time.
 */
export function TemplatesTab() {
  const { toast } = useToast();
  const { confirm, ConfirmationComponent } = useConfirmation();
  const queryClient = useQueryClient();

  const templatesQ = useQuery({ queryKey: ['comm-templates'], queryFn: () => communicationService.getTemplates() });
  const templates: CommunicationTemplate[] = templatesQ.data?.data?.items || [];
  const variables: string[] = templatesQ.data?.data?.variables || [];

  const [editing, setEditing] = useState<CommunicationTemplate | null>(null);
  const [form, setForm] = useState({ purpose: 'general' as TemplatePurpose, name: '', subject: '', bodyHtml: '', bodyText: '' });
  const [preview, setPreview] = useState<{ subject: string; bodyHtml: string; bodyText: string } | null>(null);
  const [lastFocused, setLastFocused] = useState<'subject' | 'bodyHtml' | 'bodyText'>('bodyText');
  const subjectRef = useRef<HTMLInputElement>(null);
  const htmlRef = useRef<HTMLTextAreaElement>(null);
  const textRef = useRef<HTMLTextAreaElement>(null);

  const openEditor = (t: CommunicationTemplate) => {
    setEditing(t);
    setForm({ purpose: t.purpose, name: t.name, subject: t.subject, bodyHtml: t.bodyHtml, bodyText: t.bodyText });
    setPreview(null);
  };

  const openNewCustom = () => {
    setEditing({ _id: null, purpose: 'custom', name: '', subject: '', bodyHtml: '', bodyText: '', isDefault: false });
    setForm({ purpose: 'custom', name: '', subject: '', bodyHtml: '', bodyText: '' });
    setPreview(null);
  };

  const insertVariable = (v: string) => {
    const token = `{{${v}}}`;
    const apply = (el: HTMLInputElement | HTMLTextAreaElement | null, key: 'subject' | 'bodyHtml' | 'bodyText') => {
      const value = form[key];
      const start = el?.selectionStart ?? value.length;
      const end = el?.selectionEnd ?? value.length;
      setForm({ ...form, [key]: value.slice(0, start) + token + value.slice(end) });
    };
    if (lastFocused === 'subject') apply(subjectRef.current, 'subject');
    else if (lastFocused === 'bodyHtml') apply(htmlRef.current, 'bodyHtml');
    else apply(textRef.current, 'bodyText');
  };

  const onError = (e: any) =>
    toast({ title: 'Error', description: e?.response?.data?.message || 'Something went wrong', variant: 'destructive' });

  const saveMutation = useMutation({
    mutationFn: () => {
      const payload = { purpose: form.purpose, name: form.name.trim(), subject: form.subject.trim(), bodyHtml: form.bodyHtml, bodyText: form.bodyText };
      return editing?._id
        ? communicationService.updateTemplate(editing._id, payload)
        : communicationService.createTemplate(payload);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['comm-templates'] });
      toast({ title: 'Template saved' });
      setEditing(null);
    },
    onError,
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => communicationService.deleteTemplate(id),
    onSuccess: (r) => {
      queryClient.invalidateQueries({ queryKey: ['comm-templates'] });
      toast({ title: r?.message || 'Template removed' });
      setEditing(null);
    },
    onError,
  });

  const previewMutation = useMutation({
    mutationFn: () =>
      communicationService.previewTemplate({ subject: form.subject, bodyHtml: form.bodyHtml, bodyText: form.bodyText }),
    onSuccess: (r) => setPreview(r?.data || null),
    onError,
  });

  if (templatesQ.isLoading) {
    return (
      <div className="flex justify-center py-12">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  const standard = templates.filter((t) => t.purpose !== 'custom');
  const custom = templates.filter((t) => t.purpose === 'custom');
  const isStandardEdit = editing && editing.purpose !== 'custom';

  return (
    <div className="grid gap-4 xl:grid-cols-[340px_minmax(0,1fr)] xl:items-start">
      {/* Template list */}
      <div className="space-y-4">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Standard templates</CardTitle>
            <p className="text-xs text-muted-foreground">Always available. Edit to customize for your organization.</p>
          </CardHeader>
          <CardContent className="space-y-2">
            {standard.map((t) => (
              <button
                key={t.purpose}
                type="button"
                onClick={() => openEditor(t)}
                className={`flex w-full items-center justify-between rounded-md border p-2.5 text-left text-sm transition hover:border-primary/50 ${
                  editing && editing.purpose === t.purpose && editing.purpose !== 'custom' ? 'border-primary ring-1 ring-primary/30' : ''
                }`}
              >
                <span className="flex items-center gap-2">
                  <FileText className="h-4 w-4 text-muted-foreground" /> {PURPOSE_LABELS[t.purpose]}
                </span>
                <Badge variant="outline" className={t.isDefault ? 'text-muted-foreground' : 'text-primary'}>
                  {t.isDefault ? 'Default' : 'Customized'}
                </Badge>
              </button>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center justify-between text-base">
              Custom templates
              <Button size="sm" variant="outline" onClick={openNewCustom}>
                <Plus className="mr-1 h-3.5 w-3.5" /> New
              </Button>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {custom.length === 0 && <p className="py-2 text-center text-xs text-muted-foreground">No custom templates yet.</p>}
            {custom.map((t) => (
              <button
                key={t._id}
                type="button"
                onClick={() => openEditor(t)}
                className={`flex w-full items-center justify-between rounded-md border p-2.5 text-left text-sm transition hover:border-primary/50 ${
                  editing?._id === t._id ? 'border-primary ring-1 ring-primary/30' : ''
                }`}
              >
                <span className="truncate">{t.name}</span>
              </button>
            ))}
          </CardContent>
        </Card>
      </div>

      {/* Editor */}
      {editing ? (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">
              {editing._id || editing.purpose !== 'custom' ? `Edit — ${editing.purpose === 'custom' ? editing.name || 'Custom template' : PURPOSE_LABELS[editing.purpose]}` : 'New custom template'}
            </CardTitle>
            <p className="text-xs text-muted-foreground">
              Click a variable to insert it at the cursor. Variables are filled per student when sending.
            </p>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex flex-wrap gap-1.5">
              {variables.map((v) => (
                <button
                  key={v}
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => insertVariable(v)}
                  className="rounded border bg-muted/50 px-2 py-0.5 font-mono text-[11px] hover:bg-muted"
                >
                  {`{{${v}}}`}
                </button>
              ))}
            </div>

            <div className="space-y-1">
              <Label>Template name</Label>
              <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. Sports Day Invitation" />
            </div>
            <div className="space-y-1">
              <Label>Email subject</Label>
              <Input
                ref={subjectRef}
                value={form.subject}
                onFocus={() => setLastFocused('subject')}
                onChange={(e) => setForm({ ...form, subject: e.target.value })}
              />
            </div>
            <div className="grid gap-3 lg:grid-cols-2">
              <div className="space-y-1">
                <Label>Email body (HTML)</Label>
                <Textarea
                  ref={htmlRef}
                  rows={10}
                  className="font-mono text-xs"
                  value={form.bodyHtml}
                  onFocus={() => setLastFocused('bodyHtml')}
                  onChange={(e) => setForm({ ...form, bodyHtml: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label>WhatsApp / plain-text body</Label>
                <Textarea
                  ref={textRef}
                  rows={10}
                  value={form.bodyText}
                  onFocus={() => setLastFocused('bodyText')}
                  onChange={(e) => setForm({ ...form, bodyText: e.target.value })}
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                disabled={saveMutation.isPending || !form.name.trim() || !form.subject.trim() || !form.bodyHtml.trim() || !form.bodyText.trim()}
                onClick={() => saveMutation.mutate()}
              >
                {saveMutation.isPending ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <Save className="mr-1 h-4 w-4" />} Save template
              </Button>
              <Button variant="outline" disabled={previewMutation.isPending} onClick={() => previewMutation.mutate()}>
                {previewMutation.isPending ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <Eye className="mr-1 h-4 w-4" />} Preview with sample data
              </Button>
              {isStandardEdit && editing?._id && (
                <Button
                  variant="outline"
                  className="text-destructive"
                  onClick={() =>
                    confirm(
                      {
                        title: 'Reset to default?',
                        description: 'Your customized version will be removed and the standard template restored.',
                        variant: 'destructive',
                      },
                      () => deleteMutation.mutate(editing._id!)
                    )
                  }
                >
                  <RotateCcw className="mr-1 h-4 w-4" /> Reset to default
                </Button>
              )}
              {editing?.purpose === 'custom' && editing._id && (
                <Button
                  variant="outline"
                  className="text-destructive"
                  onClick={() =>
                    confirm(
                      { title: 'Delete this template?', description: 'This cannot be undone.', variant: 'destructive' },
                      () => deleteMutation.mutate(editing._id!)
                    )
                  }
                >
                  <Trash2 className="mr-1 h-4 w-4" /> Delete
                </Button>
              )}
            </div>

            {preview && (
              <div className="space-y-3 rounded-md border bg-muted/20 p-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Preview (sample data)</p>
                <p className="text-sm"><span className="font-medium">Subject:</span> {preview.subject}</p>
                <div className="grid gap-3 lg:grid-cols-2">
                  <div>
                    <p className="mb-1 text-xs font-medium text-muted-foreground">Email</p>
                    <iframe
                      title="Email preview"
                      sandbox=""
                      srcDoc={`<body style="font-family: system-ui, sans-serif; font-size: 14px; color: #222; margin: 12px;">${preview.bodyHtml}</body>`}
                      className="h-56 w-full rounded border bg-white"
                    />
                  </div>
                  <div>
                    <p className="mb-1 text-xs font-medium text-muted-foreground">WhatsApp</p>
                    <pre className="h-56 w-full overflow-auto whitespace-pre-wrap rounded border bg-white p-3 text-xs">{preview.bodyText}</pre>
                  </div>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardContent className="flex h-48 items-center justify-center text-sm text-muted-foreground">
            Select a template on the left to view or edit it.
          </CardContent>
        </Card>
      )}
      <ConfirmationComponent />
    </div>
  );
}
