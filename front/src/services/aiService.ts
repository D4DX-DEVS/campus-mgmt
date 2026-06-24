import api from '@/lib/api';

// ── Types ────────────────────────────────────────────────────────────

export interface AiGeneratedQuestion {
  questionText: string;
  questionType: 'mcq' | 'true_false' | 'short_answer' | 'long_answer' | 'fill_blank';
  options: { optionId: string; text: string; isCorrect: boolean }[];
  correctAnswer?: string;
  marks: number;
  explanation?: string;
  difficulty: 'easy' | 'medium' | 'hard';
  tags: string[];
}

export interface AiRemarkInput {
  name: string;
  attendancePct?: number | null;
  subjects: { subject: string; mark: number | null; maxMark: number; grade?: string }[];
}

export interface AiAtRiskStudent {
  studentId: string;
  name: string;
  admissionNo: string;
  className: string;
  section?: string;
  attendancePct: number | null;
  avgMarksPct: number | null;
  riskScore: number;
  reasons: string[];
}

export interface AiAnomaly {
  type: string;
  severity: 'high' | 'medium' | 'low';
  description: string;
  items: any[];
}

export interface AiSubstituteSlot {
  slotNumber: number;
  subjectName: string;
  className: string;
  divisionName: string;
  candidates: { staffId: string; name: string; designation: string; department: string }[];
}

export interface CopilotMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface CopilotAction {
  type: 'navigate';
  path: string;
  label: string;
}

export interface CopilotResponse {
  reply: string;
  actions: CopilotAction[];
  toolsUsed: string[];
}

// ── Service ──────────────────────────────────────────────────────────

const aiService = {
  getStatus: () =>
    api.get('/ai/status').then((r) => r.data as { success: boolean; data: { enabled: boolean } }),

  generateQuestions: (data: {
    subjectName: string; className: string; chapterName?: string; topic?: string;
    sourceText?: string; count?: number; difficulty?: string; questionTypes?: string[];
    language?: string; marksPerQuestion?: number; poolId?: string;
  }) => api.post('/ai/questions', data).then((r) => r.data as { success: boolean; message: string; data: { questions: AiGeneratedQuestion[]; savedToPool: boolean } }),

  generateRemarks: (data: { students: AiRemarkInput[]; tone?: string; language?: string; maxWords?: number }) =>
    api.post('/ai/remarks', data).then((r) => r.data as { success: boolean; data: { remarks: { name: string; remark: string }[] } }),

  compose: (data: {
    kind: 'announcement' | 'email' | 'whatsapp' | 'notice' | 'letter' | 'fee_reminder';
    topic: string; audience?: string; tone?: string; language?: string;
    points?: string[]; length?: string; schoolName?: string;
  }) => api.post('/ai/compose', data).then((r) => r.data as { success: boolean; data: { subject: string; body: string } }),

  translate: (data: { text: string; targetLanguage: string }) =>
    api.post('/ai/translate', data).then((r) => r.data as { success: boolean; data: { text: string } }),

  generateHomework: (data: { className: string; subjectName: string; topic: string; difficulty?: string; language?: string }) =>
    api.post('/ai/homework', data).then((r) => r.data as { success: boolean; data: { title: string; description: string } }),

  askHelp: (question: string) =>
    api.post('/ai/help/ask', { question }).then((r) => r.data as { success: boolean; data: { answer: string; sources: { title: string; slug: string }[] } }),

  atRisk: (data: { classId?: string; days?: number; limit?: number }) =>
    api.post('/ai/at-risk', data).then((r) => r.data as { success: boolean; data: { students: AiAtRiskStudent[]; summary: string } }),

  gradeAssist: (data: { question: string; modelAnswer?: string; rubric?: string; maxMarks: number; studentAnswer: string }) =>
    api.post('/ai/grade-assist', data).then((r) => r.data as { success: boolean; data: { suggestedMarks: number; feedback: string; reasoning: string } }),

  ocr: (data: { image: string; mimeType?: string }) =>
    api.post('/ai/ocr', data).then((r) => r.data as { success: boolean; data: { extracted: Record<string, any> } }),

  analytics: (question: string) =>
    api.post('/ai/analytics', { question }).then((r) => r.data as { success: boolean; data: { answer: string; rows: any[]; title: string | null; intent: string | null } }),

  lessonContent: (data: { subjectName: string; className: string; chapterName?: string; topic: string; contentType?: string; language?: string }) =>
    api.post('/ai/lesson-content', data).then((r) => r.data as { success: boolean; data: { title: string; content: string } }),

  substitutes: (data: { staffId: string; dayOfWeek: number }) =>
    api.post('/ai/substitutes', data).then((r) => r.data as { success: boolean; data: { slots: AiSubstituteSlot[]; summary: string } }),

  accountingAnomalies: (data: { days?: number }) =>
    api.post('/ai/accounting/anomalies', data).then((r) => r.data as { success: boolean; data: { anomalies: AiAnomaly[]; summary: string; scanned: number } }),

  websiteContent: (data: { section: string; schoolName: string; points?: string[]; tone?: string; wordCount?: number; customBrief?: string }) =>
    api.post('/ai/website-content', data).then((r) => r.data as { success: boolean; data: { heading: string; content: string } }),

  copilotChat: (data: { messages: CopilotMessage[]; route?: string }) =>
    api.post('/ai/copilot', data).then((r) => r.data as { success: boolean; data: CopilotResponse }),
};

export default aiService;
