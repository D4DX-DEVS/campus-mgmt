import { useEffect, useMemo, useState } from 'react';
import { AppLayout } from '@/components/layout/AppLayout';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/contexts/AuthContext';
import { userHasAccess } from '@/utils/accessControl';
import aiService, { AiGeneratedQuestion, AiAtRiskStudent, AiAnomaly, AiSubstituteSlot } from '@/services/aiService';
import { classesApi } from '@/services/classes';
import { subjectApi } from '@/services/subjectService';
import { chapterApi } from '@/services/lmsService';
import { staffService } from '@/services/staffService';
import {
  Sparkles, Loader2, Copy, FileQuestion, MessageSquareText, PenLine,
  NotebookPen, GraduationCap, AlertTriangle, LineChart, ScanSearch,
  UserCheck, HelpCircle, Globe2, ShieldAlert, BookOpen, Languages, Pencil, X, Check,
} from 'lucide-react';

// ── shared bits ──────────────────────────────────────────────────────

type ToolKey =
  | 'questions' | 'lesson' | 'homework' | 'remarks' | 'grade'
  | 'compose' | 'translate' | 'analytics' | 'atrisk' | 'anomalies'
  | 'substitutes' | 'ocr' | 'website' | 'help';

interface ToolDef {
  key: ToolKey;
  label: string;
  description: string;
  icon: any;
  access?: { module?: string; action?: 'create' | 'read' | 'update' | 'delete'; roles?: any[] };
}

const TOOLS: ToolDef[] = [
  { key: 'questions', label: 'Question Generator', description: 'Generate quiz questions for any topic or text', icon: FileQuestion, access: { module: 'lms', action: 'create' } },
  { key: 'lesson', label: 'Lesson Content', description: 'Notes, summaries, flashcards, lesson plans', icon: BookOpen, access: { module: 'lms', action: 'create' } },
  { key: 'homework', label: 'Homework Generator', description: 'Draft homework assignments in seconds', icon: NotebookPen, access: { module: 'homework', action: 'create' } },
  { key: 'remarks', label: 'Report Remarks', description: 'Personalised report-card remarks', icon: GraduationCap, access: { module: 'marks', action: 'update' } },
  { key: 'grade', label: 'Grading Assist', description: 'Suggested scores for written answers', icon: PenLine, access: { module: 'lms', action: 'update' } },
  { key: 'compose', label: 'Message Composer', description: 'Announcements, emails, notices, reminders', icon: MessageSquareText, access: { module: 'communication', action: 'create' } },
  { key: 'translate', label: 'Translator', description: 'Translate messages for parents', icon: Languages },
  { key: 'analytics', label: 'Ask Your Data', description: 'Natural-language questions on school data', icon: LineChart, access: { module: 'reports' } },
  { key: 'atrisk', label: 'At-Risk Students', description: 'Early warning from attendance + marks', icon: AlertTriangle, access: { module: 'students' } },
  { key: 'anomalies', label: 'Expense Anomalies', description: 'Duplicates & outliers in expenses', icon: ShieldAlert, access: { module: 'accounting' } },
  { key: 'substitutes', label: 'Substitute Finder', description: 'Free teachers to cover an absence', icon: UserCheck, access: { module: 'timetable', action: 'update' } },
  { key: 'ocr', label: 'Document Scan', description: 'Extract admission details from documents', icon: ScanSearch, access: { module: 'admissions', action: 'create' } },
  { key: 'website', label: 'Website Copy', description: 'Marketing copy for your public site', icon: Globe2, access: { roles: ['platform_admin', 'org_admin', 'branch_admin'] } },
  { key: 'help', label: 'Help Assistant', description: 'Ask how to use CampusWise', icon: HelpCircle },
];

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

function CopyButton({ text }: { text: string }) {
  const { toast } = useToast();
  return (
    <Button variant="outline" size="sm" onClick={() => { navigator.clipboard.writeText(text); toast({ title: 'Copied to clipboard' }); }}>
      <Copy className="h-3.5 w-3.5 mr-1.5" /> Copy
    </Button>
  );
}

function GenerateButton({ loading, onClick, label = 'Generate' }: { loading: boolean; onClick: () => void; label?: string }) {
  return (
    <Button onClick={onClick} disabled={loading}>
      {loading ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Sparkles className="h-4 w-4 mr-2" />}
      {loading ? 'Generating…' : label}
    </Button>
  );
}

function errMsg(e: any): string {
  return e?.response?.data?.message || e?.message || 'Something went wrong. Please try again.';
}

// ── Academic pickers (real data instead of free-text) ───────────────

interface NamedOption { _id: string; name: string }

function useAcademicOptions() {
  const [classes, setClasses] = useState<NamedOption[]>([]);
  const [subjects, setSubjects] = useState<NamedOption[]>([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let alive = true;
    Promise.allSettled([
      classesApi.getClasses({ limit: 0 } as any),
      subjectApi.getAll({ limit: 0 }),
    ]).then(([cls, sub]) => {
      if (!alive) return;
      if (cls.status === 'fulfilled') setClasses(((cls.value as any)?.data || []).map((c: any) => ({ _id: c._id || c.id, name: c.name })));
      if (sub.status === 'fulfilled') setSubjects(((sub.value as any)?.data || []).map((s: any) => ({ _id: s._id || s.id, name: s.name })));
      setLoading(false);
    });
    return () => { alive = false; };
  }, []);
  return { classes, subjects, loading };
}

const CUSTOM_VALUE = '__custom__';

/** Select listing existing records, with a "Type manually" escape hatch. */
function PickField({ label, required, value, onChange, options, placeholder, loading, emptyHint }: {
  label: string;
  required?: boolean;
  value: string;
  onChange: (name: string, id?: string) => void;
  options: NamedOption[];
  placeholder?: string;
  loading?: boolean;
  emptyHint?: string;
}) {
  const [custom, setCustom] = useState(false);
  const matched = options.find((o) => o.name === value);
  const useSelect = options.length > 0 && !custom;
  return (
    <div>
      <Label>{label}{required ? ' *' : ''}</Label>
      {useSelect ? (
        <Select
          value={matched?._id || ''}
          onValueChange={(v) => {
            if (v === CUSTOM_VALUE) { setCustom(true); onChange('', undefined); return; }
            const opt = options.find((o) => o._id === v);
            onChange(opt?.name || '', opt?._id);
          }}
        >
          <SelectTrigger>
            <SelectValue placeholder={loading ? 'Loading…' : `Select ${label.toLowerCase().replace(/ \(optional\)/, '')}`} />
          </SelectTrigger>
          <SelectContent>
            {options.map((o) => <SelectItem key={o._id} value={o._id}>{o.name}</SelectItem>)}
            <SelectItem value={CUSTOM_VALUE}><span className="flex items-center gap-2"><Pencil className="h-4 w-4" /> Type manually…</span></SelectItem>
          </SelectContent>
        </Select>
      ) : (
        <div className="flex gap-1.5">
          <Input value={value} onChange={(e) => onChange(e.target.value, undefined)} placeholder={placeholder || (loading ? 'Loading…' : emptyHint)} />
          {options.length > 0 && (
            <Button type="button" variant="outline" size="sm" className="shrink-0 h-10" onClick={() => { setCustom(false); onChange('', undefined); }}>
              List
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

/** Class + Subject (+ Chapter from LMS) pickers backed by real school data. */
function AcademicFields({ form, patch, withChapter = false }: {
  form: { className: string; subjectName: string; chapterName?: string };
  patch: (p: Record<string, string>) => void;
  withChapter?: boolean;
}) {
  const { classes, subjects, loading } = useAcademicOptions();
  const [classId, setClassId] = useState<string | undefined>();
  const [subjectId, setSubjectId] = useState<string | undefined>();
  const [chapters, setChapters] = useState<NamedOption[]>([]);

  useEffect(() => {
    if (!withChapter || !classId || !subjectId) { setChapters([]); return; }
    let alive = true;
    chapterApi.getAll({ classId, subjectId, status: 'active', limit: 0 })
      .then((res: any) => { if (alive) setChapters((res?.data || []).map((c: any) => ({ _id: c._id, name: c.name }))); })
      .catch(() => { if (alive) setChapters([]); });
    return () => { alive = false; };
  }, [withChapter, classId, subjectId]);

  return (
    <>
      <PickField
        label="Class" required value={form.className} options={classes} loading={loading}
        placeholder="e.g. Grade 6" emptyHint="e.g. Grade 6"
        onChange={(name, id) => { setClassId(id); patch({ className: name, ...(withChapter ? { chapterName: '' } : {}) }); }}
      />
      <PickField
        label="Subject" required value={form.subjectName} options={subjects} loading={loading}
        placeholder="e.g. Science" emptyHint="e.g. Science"
        onChange={(name, id) => { setSubjectId(id); patch({ subjectName: name, ...(withChapter ? { chapterName: '' } : {}) }); }}
      />
      {withChapter && (
        <PickField
          label="Chapter (optional)" value={form.chapterName || ''} options={chapters}
          placeholder="e.g. Photosynthesis" emptyHint="e.g. Photosynthesis"
          onChange={(name) => patch({ chapterName: name })}
        />
      )}
    </>
  );
}

// ── Tool panels ──────────────────────────────────────────────────────

function QuestionsTool() {
  const { toast } = useToast();
  const [form, setForm] = useState({ subjectName: '', className: '', chapterName: '', topic: '', sourceText: '', count: 5, difficulty: 'mixed', types: ['mcq'] as string[], language: 'English' });
  const [loading, setLoading] = useState(false);
  const [questions, setQuestions] = useState<AiGeneratedQuestion[]>([]);

  const toggleType = (t: string) => setForm((f) => ({ ...f, types: f.types.includes(t) ? f.types.filter((x) => x !== t) : [...f.types, t] }));

  const run = async () => {
    if (!form.subjectName || !form.className) { toast({ title: 'Subject and class are required', variant: 'destructive' }); return; }
    if (form.types.length === 0) { toast({ title: 'Pick at least one question type', variant: 'destructive' }); return; }
    setLoading(true);
    try {
      const res = await aiService.generateQuestions({
        subjectName: form.subjectName, className: form.className, chapterName: form.chapterName || undefined,
        topic: form.topic || undefined, sourceText: form.sourceText || undefined, count: form.count,
        difficulty: form.difficulty, questionTypes: form.types, language: form.language,
      });
      setQuestions(res.data.questions);
      toast({ title: res.message });
    } catch (e: any) { toast({ title: errMsg(e), variant: 'destructive' }); }
    finally { setLoading(false); }
  };

  const exportText = useMemo(() => questions.map((q, i) => {
    const opts = q.options.map((o) => `   ${o.optionId}) ${o.text}${o.isCorrect ? ' ✓' : ''}`).join('\n');
    return `${i + 1}. ${q.questionText} [${q.marks} mark(s), ${q.difficulty}]\n${opts}${q.correctAnswer ? `\n   Answer: ${q.correctAnswer}` : ''}${q.explanation ? `\n   Explanation: ${q.explanation}` : ''}`;
  }).join('\n\n'), [questions]);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <AcademicFields form={form} patch={(p) => setForm((f) => ({ ...f, ...p }))} withChapter />
        <div><Label>Topic (optional)</Label><Input value={form.topic} onChange={(e) => setForm({ ...form, topic: e.target.value })} placeholder="e.g. Light reactions" /></div>
      </div>
      <div>
        <Label>Source material (optional — questions will be based only on this text)</Label>
        <Textarea rows={4} value={form.sourceText} onChange={(e) => setForm({ ...form, sourceText: e.target.value })} placeholder="Paste chapter text or notes here…" />
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <div className="w-24"><Label>Count</Label><Input type="number" min={1} max={25} value={form.count} onChange={(e) => setForm({ ...form, count: Math.max(1, Math.min(25, Number(e.target.value) || 5)) })} /></div>
        <div className="w-36">
          <Label>Difficulty</Label>
          <Select value={form.difficulty} onValueChange={(v) => setForm({ ...form, difficulty: v })}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="mixed">Mixed</SelectItem><SelectItem value="easy">Easy</SelectItem><SelectItem value="medium">Medium</SelectItem><SelectItem value="hard">Hard</SelectItem></SelectContent>
          </Select>
        </div>
        <div className="w-32"><Label>Language</Label><Input value={form.language} onChange={(e) => setForm({ ...form, language: e.target.value })} /></div>
        <div className="flex flex-wrap gap-1.5">
          {[['mcq', 'MCQ'], ['true_false', 'True/False'], ['short_answer', 'Short'], ['long_answer', 'Long'], ['fill_blank', 'Fill blank']].map(([v, l]) => (
            <Button key={v} type="button" size="sm" variant={form.types.includes(v) ? 'default' : 'outline'} onClick={() => toggleType(v)}>{l}</Button>
          ))}
        </div>
        <GenerateButton loading={loading} onClick={run} />
      </div>

      {questions.length > 0 && (
        <Card>
          <CardContent className="p-4 space-y-4">
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium">{questions.length} question(s) — review before using</p>
              <CopyButton text={exportText} />
            </div>
            {questions.map((q, i) => (
              <div key={i} className="border rounded-lg p-3 space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm font-medium">{i + 1}. {q.questionText}</p>
                  <div className="flex gap-1 shrink-0">
                    <Badge variant="outline">{q.questionType}</Badge>
                    <Badge variant="outline">{q.difficulty}</Badge>
                    <Badge variant="outline">{q.marks}m</Badge>
                  </div>
                </div>
                {q.options.length > 0 && (
                  <ul className="text-sm space-y-0.5">
                    {q.options.map((o) => (
                      <li key={o.optionId} className={o.isCorrect ? 'text-green-600 font-medium' : 'text-muted-foreground'}>
                        {o.optionId}) {o.text}{o.isCorrect ? ' ✓' : ''}
                      </li>
                    ))}
                  </ul>
                )}
                {q.correctAnswer && <p className="text-sm text-green-600">Answer: {q.correctAnswer}</p>}
                {q.explanation && <p className="text-xs text-muted-foreground">{q.explanation}</p>}
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function LessonTool() {
  const { toast } = useToast();
  const [form, setForm] = useState({ subjectName: '', className: '', chapterName: '', topic: '', contentType: 'notes', language: 'English' });
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{ title: string; content: string } | null>(null);

  const run = async () => {
    if (!form.subjectName || !form.className || !form.topic) { toast({ title: 'Subject, class and topic are required', variant: 'destructive' }); return; }
    setLoading(true);
    try {
      const res = await aiService.lessonContent({ ...form, chapterName: form.chapterName || undefined });
      setResult(res.data);
    } catch (e: any) { toast({ title: errMsg(e), variant: 'destructive' }); }
    finally { setLoading(false); }
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <AcademicFields form={form} patch={(p) => setForm((f) => ({ ...f, ...p }))} withChapter />
        <div><Label>Topic *</Label><Input value={form.topic} onChange={(e) => setForm({ ...form, topic: e.target.value })} placeholder="e.g. Light reactions" /></div>
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <div className="w-44">
          <Label>Content type</Label>
          <Select value={form.contentType} onValueChange={(v) => setForm({ ...form, contentType: v })}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="notes">Study notes</SelectItem>
              <SelectItem value="summary">Revision summary</SelectItem>
              <SelectItem value="flashcards">Flashcards</SelectItem>
              <SelectItem value="lesson_plan">Lesson plan</SelectItem>
              <SelectItem value="worksheet">Worksheet</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="w-32"><Label>Language</Label><Input value={form.language} onChange={(e) => setForm({ ...form, language: e.target.value })} /></div>
        <GenerateButton loading={loading} onClick={run} />
      </div>
      {result && (
        <Card><CardContent className="p-4 space-y-2">
          <div className="flex items-center justify-between">
            <p className="font-semibold">{result.title}</p>
            <CopyButton text={result.content} />
          </div>
          <pre className="text-sm whitespace-pre-wrap break-words font-sans text-foreground">{result.content}</pre>
        </CardContent></Card>
      )}
    </div>
  );
}

function HomeworkTool() {
  const { toast } = useToast();
  const [form, setForm] = useState({ className: '', subjectName: '', topic: '', difficulty: 'medium', language: 'English' });
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{ title: string; description: string } | null>(null);

  const run = async () => {
    if (!form.className || !form.subjectName || !form.topic) { toast({ title: 'Class, subject and topic are required', variant: 'destructive' }); return; }
    setLoading(true);
    try { setResult((await aiService.generateHomework(form)).data); }
    catch (e: any) { toast({ title: errMsg(e), variant: 'destructive' }); }
    finally { setLoading(false); }
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <AcademicFields form={form} patch={(p) => setForm((f) => ({ ...f, ...p }))} />
        <div><Label>Topic *</Label><Input value={form.topic} onChange={(e) => setForm({ ...form, topic: e.target.value })} placeholder="e.g. Fractions word problems" /></div>
      </div>
      <div className="flex items-end gap-3">
        <div className="w-36">
          <Label>Difficulty</Label>
          <Select value={form.difficulty} onValueChange={(v) => setForm({ ...form, difficulty: v })}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="easy">Easy</SelectItem><SelectItem value="medium">Medium</SelectItem><SelectItem value="hard">Hard</SelectItem></SelectContent>
          </Select>
        </div>
        <div className="w-32"><Label>Language</Label><Input value={form.language} onChange={(e) => setForm({ ...form, language: e.target.value })} /></div>
        <GenerateButton loading={loading} onClick={run} />
      </div>
      {result && (
        <Card><CardContent className="p-4 space-y-2">
          <div className="flex items-center justify-between">
            <p className="font-semibold">{result.title}</p>
            <CopyButton text={`${result.title}\n\n${result.description}`} />
          </div>
          <pre className="text-sm whitespace-pre-wrap break-words font-sans">{result.description}</pre>
          <p className="text-xs text-muted-foreground">Copy this into Homework → Assign Homework after review.</p>
        </CardContent></Card>
      )}
    </div>
  );
}

function RemarksTool() {
  const { toast } = useToast();
  const [rows, setRows] = useState<{ name: string; subjects: string; attendance: string }[]>([{ name: '', subjects: '', attendance: '' }]);
  const [tone, setTone] = useState('encouraging');
  const [language, setLanguage] = useState('English');
  const [loading, setLoading] = useState(false);
  const [remarks, setRemarks] = useState<{ name: string; remark: string }[]>([]);

  const run = async () => {
    const students = rows
      .filter((r) => r.name.trim() && r.subjects.trim())
      .map((r) => ({
        name: r.name.trim(),
        attendancePct: r.attendance ? Number(r.attendance) : null,
        subjects: r.subjects.split(',').map((s) => {
          const m = s.trim().match(/^(.+?)[\s:]+(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)$/);
          return m ? { subject: m[1].trim(), mark: Number(m[2]), maxMark: Number(m[3]) } : null;
        }).filter(Boolean) as any[],
      }))
      .filter((s) => s.subjects.length > 0);
    if (students.length === 0) {
      toast({ title: 'Add at least one student with marks like "Maths 78/100, Science 65/100"', variant: 'destructive' });
      return;
    }
    setLoading(true);
    try { setRemarks((await aiService.generateRemarks({ students, tone, language })).data.remarks); }
    catch (e: any) { toast({ title: errMsg(e), variant: 'destructive' }); }
    finally { setLoading(false); }
  };

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">Enter each student's marks as "Subject mark/max" separated by commas — e.g. <span className="font-mono">Maths 78/100, Science 65/100</span>. Remarks are drafts: review before putting them on report cards.</p>
      {rows.map((row, i) => (
        <div key={i} className="grid grid-cols-1 gap-2 sm:grid-cols-12">
          <Input className="sm:col-span-3" placeholder="Student name" value={row.name} onChange={(e) => setRows(rows.map((r, j) => j === i ? { ...r, name: e.target.value } : r))} />
          <Input className="sm:col-span-6" placeholder="Maths 78/100, Science 65/100" value={row.subjects} onChange={(e) => setRows(rows.map((r, j) => j === i ? { ...r, subjects: e.target.value } : r))} />
          <Input className="sm:col-span-2" placeholder="Att. %" type="number" value={row.attendance} onChange={(e) => setRows(rows.map((r, j) => j === i ? { ...r, attendance: e.target.value } : r))} />
          <Button variant="ghost" size="icon" className="sm:col-span-1 h-9 w-9 justify-self-end sm:justify-self-auto" onClick={() => setRows(rows.filter((_, j) => j !== i))} disabled={rows.length === 1}><X className="h-4 w-4" /></Button>
        </div>
      ))}
      <div className="flex flex-wrap items-end gap-3">
        <Button variant="outline" size="sm" onClick={() => setRows([...rows, { name: '', subjects: '', attendance: '' }])}>+ Add student</Button>
        <div className="w-40">
          <Label>Tone</Label>
          <Select value={tone} onValueChange={setTone}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="encouraging">Encouraging</SelectItem><SelectItem value="balanced">Balanced</SelectItem><SelectItem value="formal">Formal</SelectItem></SelectContent>
          </Select>
        </div>
        <div className="w-32"><Label>Language</Label><Input value={language} onChange={(e) => setLanguage(e.target.value)} /></div>
        <GenerateButton loading={loading} onClick={run} />
      </div>
      {remarks.length > 0 && (
        <Card><CardContent className="p-4 space-y-3">
          {remarks.map((r, i) => (
            <div key={i} className="border rounded-lg p-3">
              <div className="flex items-center justify-between">
                <p className="text-sm font-medium">{r.name}</p>
                {r.remark && <CopyButton text={r.remark} />}
              </div>
              <p className="text-sm text-muted-foreground mt-1">{r.remark || 'No remark generated'}</p>
            </div>
          ))}
        </CardContent></Card>
      )}
    </div>
  );
}

function GradeTool() {
  const { toast } = useToast();
  const [form, setForm] = useState({ question: '', modelAnswer: '', maxMarks: 10, studentAnswer: '' });
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{ suggestedMarks: number; feedback: string; reasoning: string } | null>(null);

  const run = async () => {
    if (!form.question || !form.studentAnswer) { toast({ title: 'Question and student answer are required', variant: 'destructive' }); return; }
    setLoading(true);
    try { setResult((await aiService.gradeAssist({ ...form, modelAnswer: form.modelAnswer || undefined })).data); }
    catch (e: any) { toast({ title: errMsg(e), variant: 'destructive' }); }
    finally { setLoading(false); }
  };

  return (
    <div className="space-y-4">
      <div><Label>Question *</Label><Textarea rows={2} value={form.question} onChange={(e) => setForm({ ...form, question: e.target.value })} /></div>
      <div><Label>Model answer (optional)</Label><Textarea rows={2} value={form.modelAnswer} onChange={(e) => setForm({ ...form, modelAnswer: e.target.value })} /></div>
      <div><Label>Student's answer *</Label><Textarea rows={4} value={form.studentAnswer} onChange={(e) => setForm({ ...form, studentAnswer: e.target.value })} /></div>
      <div className="flex items-end gap-3">
        <div className="w-28"><Label>Max marks</Label><Input type="number" min={1} value={form.maxMarks} onChange={(e) => setForm({ ...form, maxMarks: Number(e.target.value) || 10 })} /></div>
        <GenerateButton loading={loading} onClick={run} label="Suggest score" />
      </div>
      {result && (
        <Card><CardContent className="p-4 space-y-2">
          <p className="text-2xl font-bold">{result.suggestedMarks} / {form.maxMarks} <span className="text-sm font-normal text-muted-foreground">suggested — you decide the final mark</span></p>
          <div><p className="text-xs font-semibold uppercase text-muted-foreground">Feedback for student</p><p className="text-sm">{result.feedback}</p></div>
          <div><p className="text-xs font-semibold uppercase text-muted-foreground">Why this score</p><p className="text-sm text-muted-foreground">{result.reasoning}</p></div>
        </CardContent></Card>
      )}
    </div>
  );
}

function ComposeTool() {
  const { toast } = useToast();
  const [form, setForm] = useState({ kind: 'announcement', topic: '', audience: 'parents', tone: 'friendly', language: 'English', length: 'medium' });
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{ subject: string; body: string } | null>(null);

  const run = async () => {
    if (!form.topic.trim()) { toast({ title: 'Describe what the message is about', variant: 'destructive' }); return; }
    setLoading(true);
    try { setResult((await aiService.compose(form as any)).data); }
    catch (e: any) { toast({ title: errMsg(e), variant: 'destructive' }); }
    finally { setLoading(false); }
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <div>
          <Label>Type</Label>
          <Select value={form.kind} onValueChange={(v) => setForm({ ...form, kind: v })}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="announcement">Announcement</SelectItem>
              <SelectItem value="email">Email</SelectItem>
              <SelectItem value="whatsapp">WhatsApp</SelectItem>
              <SelectItem value="notice">Notice</SelectItem>
              <SelectItem value="letter">Letter</SelectItem>
              <SelectItem value="fee_reminder">Fee reminder</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label>Audience</Label>
          <Select value={form.audience} onValueChange={(v) => setForm({ ...form, audience: v })}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="parents">Parents</SelectItem><SelectItem value="students">Students</SelectItem><SelectItem value="staff">Staff</SelectItem><SelectItem value="all">Everyone</SelectItem></SelectContent>
          </Select>
        </div>
        <div>
          <Label>Tone</Label>
          <Select value={form.tone} onValueChange={(v) => setForm({ ...form, tone: v })}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="friendly">Friendly</SelectItem><SelectItem value="formal">Formal</SelectItem><SelectItem value="urgent">Urgent</SelectItem><SelectItem value="celebratory">Celebratory</SelectItem></SelectContent>
          </Select>
        </div>
        <div>
          <Label>Length</Label>
          <Select value={form.length} onValueChange={(v) => setForm({ ...form, length: v })}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="short">Short</SelectItem><SelectItem value="medium">Medium</SelectItem><SelectItem value="long">Long</SelectItem></SelectContent>
          </Select>
        </div>
        <div><Label>Language</Label><Input value={form.language} onChange={(e) => setForm({ ...form, language: e.target.value })} /></div>
      </div>
      <div>
        <Label>What is it about? *</Label>
        <Textarea rows={3} value={form.topic} onChange={(e) => setForm({ ...form, topic: e.target.value })} placeholder="e.g. School will remain closed on Friday for Republic Day; flag hoisting at 8 AM, parents invited" />
      </div>
      <GenerateButton loading={loading} onClick={run} label="Draft it" />
      {result && (
        <Card><CardContent className="p-4 space-y-2">
          <div className="flex items-center justify-between">
            <p className="font-semibold">{result.subject}</p>
            <CopyButton text={result.body} />
          </div>
          <pre className="text-sm whitespace-pre-wrap break-words font-sans">{result.body}</pre>
          <p className="text-xs text-muted-foreground">This is a draft — review it, then paste into Announcements or Communication to send.</p>
        </CardContent></Card>
      )}
    </div>
  );
}

function TranslateTool() {
  const { toast } = useToast();
  const [text, setText] = useState('');
  const [lang, setLang] = useState('Hindi');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState('');

  const run = async () => {
    if (!text.trim()) { toast({ title: 'Enter text to translate', variant: 'destructive' }); return; }
    setLoading(true);
    try { setResult((await aiService.translate({ text, targetLanguage: lang })).data.text); }
    catch (e: any) { toast({ title: errMsg(e), variant: 'destructive' }); }
    finally { setLoading(false); }
  };

  return (
    <div className="space-y-4">
      <div><Label>Text</Label><Textarea rows={5} value={text} onChange={(e) => setText(e.target.value)} /></div>
      <div className="flex items-end gap-3">
        <div className="w-48"><Label>Translate to</Label><Input value={lang} onChange={(e) => setLang(e.target.value)} placeholder="e.g. Hindi, Marathi, Arabic" /></div>
        <GenerateButton loading={loading} onClick={run} label="Translate" />
      </div>
      {result && (
        <Card><CardContent className="p-4 space-y-2">
          <div className="flex justify-end"><CopyButton text={result} /></div>
          <pre className="text-sm whitespace-pre-wrap break-words font-sans">{result}</pre>
        </CardContent></Card>
      )}
    </div>
  );
}

function AnalyticsTool() {
  const { toast } = useToast();
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{ answer: string; rows: any[]; title: string | null } | null>(null);

  const run = async (q?: string) => {
    const query = (q ?? question).trim();
    if (!query) return;
    if (q) setQuestion(q);
    setLoading(true);
    try { setResult((await aiService.analytics(query)).data); }
    catch (e: any) { toast({ title: errMsg(e), variant: 'destructive' }); }
    finally { setLoading(false); }
  };

  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        <Input value={question} onChange={(e) => setQuestion(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && run()} placeholder='e.g. "Fee collection by class in the last 3 months"' />
        <GenerateButton loading={loading} onClick={() => run()} label="Ask" />
      </div>
      <div className="flex flex-wrap gap-1.5">
        {['Fee collection by month', 'Expenses by category last 3 months', 'Student count by class', 'Monthly attendance rate', 'Admissions pipeline'].map((s) => (
          <Button key={s} variant="outline" size="sm" onClick={() => run(s)}>{s}</Button>
        ))}
      </div>
      {result && (
        <Card><CardContent className="p-4 space-y-3">
          <p className="text-sm break-words">{result.answer}</p>
          {result.rows.length > 0 && (
            <div className="border rounded-lg overflow-x-auto">
              {result.title && <p className="text-xs font-semibold uppercase text-muted-foreground px-3 pt-2">{result.title}</p>}
              <table className="w-full min-w-[420px] text-sm">
                <tbody>
                  {result.rows.map((r, i) => (
                    <tr key={i} className="border-t">
                      <td className="px-3 py-1.5 font-medium">{String(r._id ?? '—')}</td>
                      {'total' in r && <td className="px-3 py-1.5 text-right">₹{Number(r.total).toLocaleString('en-IN')}</td>}
                      {'ratePct' in r && <td className="px-3 py-1.5 text-right">{r.ratePct}%</td>}
                      {'count' in r && <td className="px-3 py-1.5 text-right text-muted-foreground">{r.count} rec.</td>}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent></Card>
      )}
    </div>
  );
}

function AtRiskTool() {
  const { toast } = useToast();
  const [classes, setClasses] = useState<{ _id: string; name: string }[]>([]);
  const [classId, setClassId] = useState('__all__');
  const [days, setDays] = useState(60);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{ students: AiAtRiskStudent[]; summary: string } | null>(null);

  useEffect(() => {
    classesApi.getClasses({ limit: 0 } as any).then((res: any) => setClasses(res?.data || [])).catch(() => {});
  }, []);

  const run = async () => {
    setLoading(true);
    try { setResult((await aiService.atRisk({ classId: classId === '__all__' ? undefined : classId, days })).data); }
    catch (e: any) { toast({ title: errMsg(e), variant: 'destructive' }); }
    finally { setLoading(false); }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <div className="w-52">
          <Label>Class</Label>
          <Select value={classId} onValueChange={setClassId}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="__all__">All classes</SelectItem>
              {classes.map((c) => <SelectItem key={c._id} value={c._id}>{c.name}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div className="w-32"><Label>Period (days)</Label><Input type="number" min={14} max={180} value={days} onChange={(e) => setDays(Number(e.target.value) || 60)} /></div>
        <GenerateButton loading={loading} onClick={run} label="Analyse" />
      </div>
      {result && (
        <>
          <Card><CardContent className="p-4"><p className="text-sm">{result.summary}</p></CardContent></Card>
          {result.students.map((s) => (
            <div key={s.studentId} className="border rounded-lg p-3 flex items-start justify-between gap-3">
              <div>
                <p className="text-sm font-medium">{s.name} <span className="text-muted-foreground font-normal">({s.admissionNo} · {s.className}{s.section ? `-${s.section}` : ''})</span></p>
                <ul className="text-sm text-muted-foreground mt-1 list-disc pl-4">
                  {s.reasons.map((r, i) => <li key={i}>{r}</li>)}
                </ul>
              </div>
              <Badge variant={s.riskScore >= 70 ? 'destructive' : 'secondary'}>Risk {s.riskScore}</Badge>
            </div>
          ))}
          {result.students.length === 0 && <p className="text-sm text-muted-foreground text-center py-4">No students flagged. All attendance and marks look healthy.</p>}
        </>
      )}
    </div>
  );
}

function AnomaliesTool() {
  const { toast } = useToast();
  const [days, setDays] = useState(90);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{ anomalies: AiAnomaly[]; summary: string; scanned: number } | null>(null);

  const run = async () => {
    setLoading(true);
    try { setResult((await aiService.accountingAnomalies({ days })).data); }
    catch (e: any) { toast({ title: errMsg(e), variant: 'destructive' }); }
    finally { setLoading(false); }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-end gap-3">
        <div className="w-32"><Label>Scan period (days)</Label><Input type="number" min={7} max={365} value={days} onChange={(e) => setDays(Number(e.target.value) || 90)} /></div>
        <GenerateButton loading={loading} onClick={run} label="Scan expenses" />
      </div>
      {result && (
        <>
          <Card><CardContent className="p-4"><p className="text-sm">{result.summary}</p><p className="text-xs text-muted-foreground mt-1">{result.scanned} expense(s) scanned.</p></CardContent></Card>
          {result.anomalies.map((a, i) => (
            <div key={i} className="border rounded-lg p-3 flex items-start gap-3">
              <Badge variant={a.severity === 'high' ? 'destructive' : 'secondary'} className="mt-0.5 shrink-0">{a.severity}</Badge>
              <div>
                <p className="text-sm font-medium">{a.type === 'possible_duplicate' ? 'Possible duplicate' : 'Unusual amount'}</p>
                <p className="text-sm text-muted-foreground">{a.description}</p>
              </div>
            </div>
          ))}
        </>
      )}
    </div>
  );
}

function SubstitutesTool() {
  const { toast } = useToast();
  const [staff, setStaff] = useState<{ _id: string; name: string }[]>([]);
  const [staffId, setStaffId] = useState('');
  const [dayOfWeek, setDayOfWeek] = useState(String(new Date().getDay()));
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{ slots: AiSubstituteSlot[]; summary: string } | null>(null);

  useEffect(() => {
    staffService.getStaff({ limit: 0 } as any).then((res: any) => setStaff(res?.data || [])).catch(() => {});
  }, []);

  const run = async () => {
    if (!staffId) { toast({ title: 'Select the absent teacher', variant: 'destructive' }); return; }
    setLoading(true);
    try { setResult((await aiService.substitutes({ staffId, dayOfWeek: Number(dayOfWeek) })).data); }
    catch (e: any) { toast({ title: errMsg(e), variant: 'destructive' }); }
    finally { setLoading(false); }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <div className="w-60">
          <Label>Absent teacher</Label>
          <Select value={staffId} onValueChange={setStaffId}>
            <SelectTrigger><SelectValue placeholder="Select teacher" /></SelectTrigger>
            <SelectContent>{staff.map((s) => <SelectItem key={s._id} value={s._id}>{s.name}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <div className="w-40">
          <Label>Day</Label>
          <Select value={dayOfWeek} onValueChange={setDayOfWeek}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>{DAY_NAMES.map((d, i) => <SelectItem key={i} value={String(i)}>{d}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <GenerateButton loading={loading} onClick={run} label="Find substitutes" />
      </div>
      {result && (
        <>
          <Card><CardContent className="p-4"><p className="text-sm whitespace-pre-wrap break-words">{result.summary}</p></CardContent></Card>
          {result.slots.map((slot, i) => (
            <div key={i} className="border rounded-lg p-3">
              <p className="text-sm font-medium">Period {slot.slotNumber} — {slot.subjectName} ({slot.className}{slot.divisionName ? ` ${slot.divisionName}` : ''})</p>
              {slot.candidates.length > 0 ? (
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {slot.candidates.map((c) => (
                    <Badge key={c.staffId} variant="outline">{c.name}{c.department ? ` · ${c.department}` : ''}</Badge>
                  ))}
                </div>
              ) : <p className="text-sm text-muted-foreground mt-1">No free staff found for this period.</p>}
            </div>
          ))}
        </>
      )}
    </div>
  );
}

function OcrTool() {
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);
  const [result, setResult] = useState<Record<string, any> | null>(null);

  const onFile = (file: File | null) => {
    if (!file) return;
    if (file.size > 6 * 1024 * 1024) { toast({ title: 'Image too large (max 6 MB)', variant: 'destructive' }); return; }
    const reader = new FileReader();
    reader.onload = () => setPreview(String(reader.result));
    reader.readAsDataURL(file);
    setResult(null);
  };

  const run = async () => {
    if (!preview) { toast({ title: 'Choose a document image first', variant: 'destructive' }); return; }
    setLoading(true);
    try { setResult((await aiService.ocr({ image: preview })).data.extracted); }
    catch (e: any) { toast({ title: errMsg(e), variant: 'destructive' }); }
    finally { setLoading(false); }
  };

  const FIELD_LABELS: Record<string, string> = {
    docType: 'Document type', applicantName: 'Applicant name', dateOfBirth: 'Date of birth', gender: 'Gender',
    fatherName: "Father's name", motherName: "Mother's name", guardianName: 'Guardian', address: 'Address',
    phone: 'Phone', email: 'Email', previousSchool: 'Previous school', classApplyingFor: 'Class applying for',
    confidenceNote: 'Legibility',
  };

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">Upload a photo of a birth certificate, transfer certificate or report card. Extracted details can be copied into a new admission enquiry — always verify against the original.</p>
      <Input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => onFile(e.target.files?.[0] || null)} />
      {preview && <img src={preview} alt="Document preview" className="max-h-64 rounded-lg border" />}
      <GenerateButton loading={loading} onClick={run} label="Extract details" />
      {result && (
        <Card><CardContent className="p-4 overflow-x-auto">
          <table className="w-full min-w-[280px] text-sm">
            <tbody>
              {Object.entries(result).filter(([, v]) => v != null && v !== '').map(([k, v]) => (
                <tr key={k} className="border-t first:border-t-0">
                  <td className="py-1.5 pr-3 text-muted-foreground whitespace-nowrap align-top">{FIELD_LABELS[k] || k}</td>
                  <td className="py-1.5 font-medium break-words">{String(v)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent></Card>
      )}
    </div>
  );
}

function WebsiteTool() {
  const { toast } = useToast();
  const [form, setForm] = useState({ section: 'about', schoolName: '', tone: 'aspirational', wordCount: 120, customBrief: '' });
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{ heading: string; content: string } | null>(null);

  const run = async () => {
    if (!form.schoolName.trim()) { toast({ title: 'Enter the school name', variant: 'destructive' }); return; }
    setLoading(true);
    try { setResult((await aiService.websiteContent(form)).data); }
    catch (e: any) { toast({ title: errMsg(e), variant: 'destructive' }); }
    finally { setLoading(false); }
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div>
          <Label>Section</Label>
          <Select value={form.section} onValueChange={(v) => setForm({ ...form, section: v })}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="hero">Hero headline</SelectItem>
              <SelectItem value="about">About us</SelectItem>
              <SelectItem value="admissions">Admissions</SelectItem>
              <SelectItem value="academics">Academics</SelectItem>
              <SelectItem value="facilities">Facilities</SelectItem>
              <SelectItem value="custom">Custom brief</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div><Label>School name *</Label><Input value={form.schoolName} onChange={(e) => setForm({ ...form, schoolName: e.target.value })} /></div>
        <div>
          <Label>Tone</Label>
          <Select value={form.tone} onValueChange={(v) => setForm({ ...form, tone: v })}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="warm">Warm</SelectItem><SelectItem value="professional">Professional</SelectItem><SelectItem value="aspirational">Aspirational</SelectItem></SelectContent>
          </Select>
        </div>
        <div><Label>Word count</Label><Input type="number" min={30} max={500} value={form.wordCount} onChange={(e) => setForm({ ...form, wordCount: Number(e.target.value) || 120 })} /></div>
      </div>
      {form.section === 'custom' && (
        <div><Label>Brief</Label><Textarea rows={2} value={form.customBrief} onChange={(e) => setForm({ ...form, customBrief: e.target.value })} placeholder="Describe the section you want written" /></div>
      )}
      <GenerateButton loading={loading} onClick={run} label="Write copy" />
      {result && (
        <Card><CardContent className="p-4 space-y-2">
          <div className="flex items-center justify-between">
            <p className="font-semibold">{result.heading}</p>
            <CopyButton text={`${result.heading}\n\n${result.content}`} />
          </div>
          <p className="text-sm whitespace-pre-wrap break-words">{result.content}</p>
        </CardContent></Card>
      )}
    </div>
  );
}

function HelpTool() {
  const { toast } = useToast();
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{ answer: string; sources: { title: string; slug: string }[] } | null>(null);

  const run = async () => {
    if (!question.trim()) return;
    setLoading(true);
    try { setResult((await aiService.askHelp(question)).data); }
    catch (e: any) { toast({ title: errMsg(e), variant: 'destructive' }); }
    finally { setLoading(false); }
  };

  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        <Input value={question} onChange={(e) => setQuestion(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && run()} placeholder='e.g. "How do I auto-generate a timetable?"' />
        <GenerateButton loading={loading} onClick={run} label="Ask" />
      </div>
      {result && (
        <Card><CardContent className="p-4 space-y-3">
          <p className="text-sm whitespace-pre-wrap break-words">{result.answer}</p>
          {result.sources.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {result.sources.map((s) => <Badge key={s.slug} variant="outline">{s.title}</Badge>)}
            </div>
          )}
        </CardContent></Card>
      )}
    </div>
  );
}

// ── Page ─────────────────────────────────────────────────────────────

const AiStudio = () => {
  const { user } = useAuth();
  const [aiEnabled, setAiEnabled] = useState<boolean | null>(null);
  const [active, setActive] = useState<ToolKey | null>(null);

  useEffect(() => {
    aiService.getStatus().then((r) => setAiEnabled(r.data.enabled)).catch(() => setAiEnabled(false));
  }, []);

  const visibleTools = useMemo(
    () => TOOLS.filter((t) => !t.access || userHasAccess(user, t.access as any)),
    [user]
  );

  const activeTool = visibleTools.find((t) => t.key === active) || null;

  const renderTool = (key: ToolKey) => {
    switch (key) {
      case 'questions': return <QuestionsTool />;
      case 'lesson': return <LessonTool />;
      case 'homework': return <HomeworkTool />;
      case 'remarks': return <RemarksTool />;
      case 'grade': return <GradeTool />;
      case 'compose': return <ComposeTool />;
      case 'translate': return <TranslateTool />;
      case 'analytics': return <AnalyticsTool />;
      case 'atrisk': return <AtRiskTool />;
      case 'anomalies': return <AnomaliesTool />;
      case 'substitutes': return <SubstitutesTool />;
      case 'ocr': return <OcrTool />;
      case 'website': return <WebsiteTool />;
      case 'help': return <HelpTool />;
    }
  };

  return (
    <AppLayout>
      <div className="space-y-6">
        <PageHeader
          title="AI Studio"
          subtitle="AI-assisted drafting, generation and insights — everything stays a draft until you approve it"
          icon={Sparkles}
        />

        {aiEnabled === false && (
          <Card className="border-amber-500">
            <CardContent className="p-4 flex items-center gap-3">
              <AlertTriangle className="h-5 w-5 text-amber-500 shrink-0" />
              <p className="text-sm">AI is not configured on this server. Some tools (insights, substitutes, anomaly scanning) still work with rule-based logic; generation tools need a Gemini API key. Ask your administrator to set <span className="font-mono">GEMINI_API_KEY</span>.</p>
            </CardContent>
          </Card>
        )}

        {!activeTool ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {visibleTools.map((tool) => {
              const Icon = tool.icon;
              return (
                <button
                  key={tool.key}
                  onClick={() => setActive(tool.key)}
                  className="text-left bg-card border rounded-xl p-4 hover:border-primary/50 hover:shadow-sm transition-all"
                >
                  <div className="h-9 w-9 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center mb-3">
                    <Icon className="h-4.5 w-4.5" style={{ width: 18, height: 18 }} />
                  </div>
                  <p className="text-sm font-semibold">{tool.label}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">{tool.description}</p>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <Button variant="ghost" size="sm" onClick={() => setActive(null)}>← All tools</Button>
              <activeTool.icon className="h-4 w-4 text-indigo-600" />
              <p className="text-base font-semibold">{activeTool.label}</p>
            </div>
            <Card>
              <CardContent className="p-5">
                {renderTool(activeTool.key)}
              </CardContent>
            </Card>
          </div>
        )}
      </div>
    </AppLayout>
  );
};

export default AiStudio;
