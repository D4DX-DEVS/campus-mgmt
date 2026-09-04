import { useEffect, useState } from 'react';
import { useQuery, useMutation } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Loader2, Send, Eye, AlertTriangle, Mail, MessageCircle, Pencil } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { classesApi, Class } from '@/services/classes';
import { divisionsApi, Division } from '@/services/divisions';
import { studentService } from '@/services/studentService';
import {
  communicationService,
  CommunicationTemplate,
  SendMessagePayload,
} from '@/services/operationsService';

const PURPOSE_LABELS: Record<string, string> = {
  appreciation: 'Appreciation',
  warning: 'Warning',
  fee_reminder: 'Fee Reminder',
  absence: 'Absence',
  general: 'General',
  custom: 'Custom',
};

const SCOPE_LABELS: Record<string, string> = {
  branch: 'Whole branch',
  class: 'A class',
  division: 'A division',
  student: 'Specific students',
};

/**
 * Communication → Compose: pick a template (or write a custom message), choose
 * recipients (branch / class / division / students — messages go to each
 * student's parent contact), pick channels and send.
 */
export function ComposeTab({ config }: { config: { email: boolean; whatsapp: boolean } }) {
  const { toast } = useToast();

  // Template / message
  const templatesQ = useQuery({ queryKey: ['comm-templates'], queryFn: () => communicationService.getTemplates() });
  const templates: CommunicationTemplate[] = templatesQ.data?.data?.items || [];
  const [templateSel, setTemplateSel] = useState<string>(''); // template _id, `purpose:<p>` for defaults, or 'custom'
  const [customForm, setCustomForm] = useState({ subject: '', bodyHtml: '', bodyText: '' });

  // Channels
  const [channels, setChannels] = useState({ email: true, whatsapp: true });
  useEffect(() => {
    setChannels({ email: config.email, whatsapp: config.whatsapp });
  }, [config.email, config.whatsapp]);

  // Recipients
  const [scope, setScope] = useState<'branch' | 'class' | 'division' | 'student'>('class');
  const [classes, setClasses] = useState<Class[]>([]);
  const [divisions, setDivisions] = useState<Division[]>([]);
  const [students, setStudents] = useState<any[]>([]);
  const [classId, setClassId] = useState('');
  const [divisionId, setDivisionId] = useState('');
  const [studentIds, setStudentIds] = useState<string[]>([]);
  const [studentSearch, setStudentSearch] = useState('');

  useEffect(() => {
    classesApi.getClasses({ limit: 100, status: 'active' }).then((r) => setClasses(r.data || [])).catch(() => {});
  }, []);
  useEffect(() => {
    if (classId) {
      divisionsApi.getDivisionsByClass(classId).then((r) => setDivisions(r.data || [])).catch(() => setDivisions([]));
    } else {
      setDivisions([]);
    }
  }, [classId]);
  useEffect(() => {
    if (studentSearch.length >= 2) {
      studentService
        .getStudents({ search: studentSearch, ...(classId ? { classId } : {}), limit: 20 })
        .then((r: any) => setStudents(r?.data || []))
        .catch(() => {});
    }
  }, [studentSearch, classId]);

  const toggleStudent = (id: string) =>
    setStudentIds((prev) => (prev.includes(id) ? prev.filter((s) => s !== id) : [...prev, id]));

  // Preview
  const [preview, setPreview] = useState<{ subject: string; bodyHtml: string; bodyText: string } | null>(null);

  const selectedTemplate =
    templateSel && templateSel !== 'custom'
      ? templates.find((t) => (t._id ? t._id === templateSel : `purpose:${t.purpose}` === templateSel))
      : undefined;
  const isCustom = templateSel === 'custom';
  const messageContent = isCustom
    ? customForm
    : selectedTemplate
      ? { subject: selectedTemplate.subject, bodyHtml: selectedTemplate.bodyHtml, bodyText: selectedTemplate.bodyText }
      : null;

  const previewMutation = useMutation({
    mutationFn: () => communicationService.previewTemplate({ ...messageContent! }),
    onSuccess: (r) => setPreview(r?.data || null),
    onError: (e: any) =>
      toast({ title: 'Error', description: e?.response?.data?.message || 'Preview failed', variant: 'destructive' }),
  });

  const recipientsValid =
    (scope === 'branch') ||
    (scope === 'class' && !!classId) ||
    (scope === 'division' && !!divisionId) ||
    (scope === 'student' && studentIds.length > 0);

  const canSend =
    Boolean(messageContent && messageContent.bodyText && (channels.email || channels.whatsapp)) &&
    (!channels.email || Boolean(messageContent?.subject && messageContent?.bodyHtml)) &&
    recipientsValid;

  const sendMutation = useMutation({
    mutationFn: () => {
      const payload: SendMessagePayload = {
        ...(selectedTemplate?._id ? { templateId: selectedTemplate._id } : {}),
        ...(selectedTemplate && !selectedTemplate._id ? { purpose: selectedTemplate.purpose } : {}),
        ...(isCustom ? { subject: customForm.subject, bodyHtml: customForm.bodyHtml, bodyText: customForm.bodyText } : {}),
        channels,
        recipients: {
          scope,
          ...(scope === 'class' ? { classId } : {}),
          ...(scope === 'division' ? { divisionId } : {}),
          ...(scope === 'student' ? { studentIds } : {}),
        },
      };
      return communicationService.send(payload);
    },
    onSuccess: (r) => {
      const d = r?.data || {};
      toast({
        title: 'Send complete',
        description: `${d.sent ?? 0} sent, ${d.failed ?? 0} failed${
          (d.byChannel?.email?.skipped || 0) + (d.byChannel?.whatsapp?.skipped || 0) > 0
            ? `, ${(d.byChannel?.email?.skipped || 0) + (d.byChannel?.whatsapp?.skipped || 0)} skipped (no contact on file)`
            : ''
        }.`,
      });
      setPreview(null);
    },
    onError: (e: any) =>
      toast({ title: 'Error', description: e?.response?.data?.message || 'Failed to send', variant: 'destructive' }),
  });

  const standardOptions = templates.filter((t) => t.purpose !== 'custom');
  const customOptions = templates.filter((t) => t.purpose === 'custom');

  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_360px] xl:items-start">
      <div className="space-y-4">
        {/* Message */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Message</CardTitle>
            <p className="text-xs text-muted-foreground">
              Use a template (personalized per student with {'{{variables}}'}) or write a one-off message.
            </p>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="space-y-1">
              <Label>Template</Label>
              <Select value={templateSel} onValueChange={(v) => { setTemplateSel(v); setPreview(null); }}>
                <SelectTrigger>
                  <SelectValue placeholder="Choose a template…" />
                </SelectTrigger>
                <SelectContent>
                  {standardOptions.map((t) => (
                    <SelectItem key={t.purpose} value={t._id || `purpose:${t.purpose}`}>
                      {PURPOSE_LABELS[t.purpose]} — {t.name}
                    </SelectItem>
                  ))}
                  {customOptions.map((t) => (
                    <SelectItem key={t._id} value={t._id!}>
                      Custom — {t.name}
                    </SelectItem>
                  ))}
                  <SelectItem value="custom">
                    <span className="flex items-center gap-1.5"><Pencil className="h-3.5 w-3.5" /> Write a custom message</span>
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>

            {isCustom && (
              <div className="space-y-3">
                <div className="space-y-1">
                  <Label>Email subject</Label>
                  <Input value={customForm.subject} onChange={(e) => setCustomForm({ ...customForm, subject: e.target.value })} />
                </div>
                <div className="grid gap-3 lg:grid-cols-2">
                  <div className="space-y-1">
                    <Label>Email body (HTML allowed)</Label>
                    <Textarea rows={6} value={customForm.bodyHtml} onChange={(e) => setCustomForm({ ...customForm, bodyHtml: e.target.value })} />
                  </div>
                  <div className="space-y-1">
                    <Label>WhatsApp / plain-text body</Label>
                    <Textarea rows={6} value={customForm.bodyText} onChange={(e) => setCustomForm({ ...customForm, bodyText: e.target.value })} />
                  </div>
                </div>
              </div>
            )}

            {selectedTemplate && (
              <div className="rounded-md border bg-muted/20 p-3 text-sm">
                <p className="font-medium">{selectedTemplate.name}</p>
                <p className="mt-1 text-xs text-muted-foreground">Subject: {selectedTemplate.subject}</p>
                <p className="mt-1 line-clamp-3 whitespace-pre-wrap text-xs text-muted-foreground">{selectedTemplate.bodyText}</p>
                <p className="mt-2 text-[11px] text-muted-foreground">
                  Edit this template under the <span className="font-medium">Templates</span> tab.
                </p>
              </div>
            )}

            {messageContent && (
              <Button variant="outline" size="sm" disabled={previewMutation.isPending} onClick={() => previewMutation.mutate()}>
                {previewMutation.isPending ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <Eye className="mr-1 h-4 w-4" />}
                Preview with sample data
              </Button>
            )}

            {preview && (
              <div className="space-y-2 rounded-md border bg-muted/20 p-3">
                <p className="text-sm"><span className="font-medium">Subject:</span> {preview.subject}</p>
                <div className="grid gap-3 lg:grid-cols-2">
                  <iframe
                    title="Email preview"
                    sandbox=""
                    srcDoc={`<body style="font-family: system-ui, sans-serif; font-size: 14px; color: #222; margin: 12px;">${preview.bodyHtml}</body>`}
                    className="h-44 w-full rounded border bg-white"
                  />
                  <pre className="h-44 w-full overflow-auto whitespace-pre-wrap rounded border bg-white p-3 text-xs">{preview.bodyText}</pre>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Recipients */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Recipients</CardTitle>
            <p className="text-xs text-muted-foreground">
              Messages go to each student's parent contact (father → mother → guardian).
            </p>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="space-y-1">
              <Label>Send to</Label>
              <Select
                value={scope}
                onValueChange={(v: any) => {
                  setScope(v);
                  setClassId('');
                  setDivisionId('');
                  setStudentIds([]);
                  setStudentSearch('');
                }}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(SCOPE_LABELS).map(([k, label]) => (
                    <SelectItem key={k} value={k}>{label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {['class', 'division', 'student'].includes(scope) && (
              <div className="space-y-1">
                <Label>Class{scope === 'student' ? ' (optional filter)' : ''}</Label>
                <Select value={classId} onValueChange={(v) => { setClassId(v); setDivisionId(''); }}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select class" />
                  </SelectTrigger>
                  <SelectContent>
                    {classes.map((c) => (
                      <SelectItem key={c._id} value={c._id}>{c.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            {scope === 'division' && divisions.length > 0 && (
              <div className="space-y-1">
                <Label>Division</Label>
                <Select value={divisionId} onValueChange={setDivisionId}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select division" />
                  </SelectTrigger>
                  <SelectContent>
                    {divisions.map((d) => (
                      <SelectItem key={d._id} value={d._id}>{d.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            {scope === 'student' && (
              <div className="space-y-1">
                <Label>Search & select students</Label>
                <Input value={studentSearch} onChange={(e) => setStudentSearch(e.target.value)} placeholder="Type a student name…" />
                {students.length > 0 && (
                  <div className="mt-2 max-h-40 space-y-1 overflow-y-auto rounded border p-2">
                    {students.map((s: any) => (
                      <label key={s._id} className="flex items-center gap-2 text-sm">
                        <Checkbox checked={studentIds.includes(s._id)} onCheckedChange={() => toggleStudent(s._id)} />
                        {s.name} <span className="text-xs text-muted-foreground">({s.admissionNo})</span>
                      </label>
                    ))}
                  </div>
                )}
                {studentIds.length > 0 && (
                  <p className="text-xs text-muted-foreground">{studentIds.length} student(s) selected</p>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Channels + send */}
      <Card className="xl:sticky xl:top-4">
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Channels</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <label className={`flex items-center justify-between rounded-md border p-3 ${!config.email ? 'opacity-60' : ''}`}>
            <span className="flex items-center gap-2 text-sm">
              <Mail className="h-4 w-4" /> Email
              {!config.email && (
                <Badge variant="outline" className="text-amber-600">
                  <AlertTriangle className="mr-1 h-3 w-3" /> Not configured
                </Badge>
              )}
            </span>
            <Checkbox
              checked={channels.email}
              disabled={!config.email}
              onCheckedChange={(v) => setChannels({ ...channels, email: Boolean(v) })}
            />
          </label>
          <label className={`flex items-center justify-between rounded-md border p-3 ${!config.whatsapp ? 'opacity-60' : ''}`}>
            <span className="flex items-center gap-2 text-sm">
              <MessageCircle className="h-4 w-4" /> WhatsApp
              {!config.whatsapp && (
                <Badge variant="outline" className="text-amber-600">
                  <AlertTriangle className="mr-1 h-3 w-3" /> Not configured
                </Badge>
              )}
            </span>
            <Checkbox
              checked={channels.whatsapp}
              disabled={!config.whatsapp}
              onCheckedChange={(v) => setChannels({ ...channels, whatsapp: Boolean(v) })}
            />
          </label>

          <p className="text-[11px] text-muted-foreground">
            Personalized templates are sent one-by-one per parent; identical messages to large groups are queued
            through the bulk WhatsApp API automatically.
          </p>

          <Button className="w-full" disabled={!canSend || sendMutation.isPending} onClick={() => sendMutation.mutate()}>
            {sendMutation.isPending ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <Send className="mr-1 h-4 w-4" />}
            Send messages
          </Button>
          {sendMutation.data?.data && (
            <div className="rounded-md border bg-muted/20 p-3 text-xs">
              <p className="font-medium">Last send</p>
              <p>Email: {sendMutation.data.data.byChannel?.email?.sent ?? 0} sent, {sendMutation.data.data.byChannel?.email?.failed ?? 0} failed, {sendMutation.data.data.byChannel?.email?.skipped ?? 0} skipped</p>
              <p>WhatsApp: {sendMutation.data.data.byChannel?.whatsapp?.sent ?? 0} sent, {sendMutation.data.data.byChannel?.whatsapp?.failed ?? 0} failed, {sendMutation.data.data.byChannel?.whatsapp?.skipped ?? 0} skipped</p>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
