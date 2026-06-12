/**
 * AI routes — every AI-assisted capability in the platform.
 *
 * Design rules (mirrors the proven timetable AI pattern):
 *  - Each endpoint is guarded by the permission of the TARGET module
 *    (e.g. generating questions requires lms:create) — no separate AI permission.
 *  - AI output is ALWAYS a draft returned to the client; nothing is auto-sent.
 *    (exception: /questions can append into an existing QuestionPool when poolId
 *     is supplied, since pools are themselves draft material for assessments)
 *  - All AI output is validated/normalized server-side before returning.
 *  - Features degrade gracefully: GET /status tells the frontend whether AI is on.
 */
import express from 'express';
import { Types } from 'mongoose';
import Joi from 'joi';
import { authenticate, authorize, checkPermission } from '../middleware/auth';
import { validate } from '../middleware/validation';
import { AuthenticatedRequest } from '../types';
import { getOrgBranchFilter } from '../utils/orgFilter';
import { isAiEnabled, generateText, generateJson, AI_MODELS, AiCallContext } from '../services/aiService';
import { AnalyticsIntent, runAnalyticsIntent } from '../services/analyticsIntents';
import { runCopilotAgent, CopilotMessage } from '../services/copilotAgent';
import { QuestionPool, IQuestionPoolItem } from '../models/QuestionPool';
import { HelpArticle } from '../models/HelpArticle';
import { Student } from '../models/Student';
import { Attendance } from '../models/Attendance';
import { MarkSheet } from '../models/MarkSheet';
import { FeePayment } from '../models/FeePayment';
import { Expense } from '../models/Expense';
import { Income } from '../models/Income';
import { Admission } from '../models/Admission';
import { Staff } from '../models/Staff';
import { Timetable } from '../models/Timetable';

const router = express.Router();
router.use(authenticate);

function ctx(req: AuthenticatedRequest, feature: string): AiCallContext {
  const orgBranch = getOrgBranchFilter(req);
  return {
    feature,
    userId: String(req.user!._id),
    userName: req.user!.name,
    organizationId: orgBranch.organizationId,
    branchId: orgBranch.branchId,
  };
}

function aiUnavailable(res: express.Response) {
  return res.status(503).json({
    success: false,
    message: 'AI is not configured on this server. Add GEMINI_API_KEY to enable AI features.',
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/ai/status — lets the frontend show/hide AI affordances
// ─────────────────────────────────────────────────────────────────────────────
router.get('/status', (req: AuthenticatedRequest, res) => {
  res.json({ success: true, data: { enabled: isAiEnabled() } });
});

// ─────────────────────────────────────────────────────────────────────────────
// 1. Question / Quiz generator  →  lms:create
// ─────────────────────────────────────────────────────────────────────────────
const questionsSchema = Joi.object({
  subjectName: Joi.string().min(1).max(100).required(),
  className: Joi.string().min(1).max(100).required(),
  chapterName: Joi.string().allow('', null),
  topic: Joi.string().allow('', null),
  sourceText: Joi.string().max(20000).allow('', null),
  count: Joi.number().integer().min(1).max(25).default(5),
  difficulty: Joi.string().valid('easy', 'medium', 'hard', 'mixed').default('mixed'),
  questionTypes: Joi.array().items(Joi.string().valid('mcq', 'true_false', 'short_answer', 'long_answer', 'fill_blank')).min(1).default(['mcq']),
  language: Joi.string().max(40).default('English'),
  marksPerQuestion: Joi.number().min(0.5).max(20).default(1),
  poolId: Joi.string().allow('', null), // optional: append into an existing pool
});

router.post('/questions', checkPermission('lms', 'create'), validate(questionsSchema), async (req: AuthenticatedRequest, res) => {
  if (!isAiEnabled()) return aiUnavailable(res);
  try {
    const { subjectName, className, chapterName, topic, sourceText, count = 5, difficulty = 'mixed', questionTypes = ['mcq'], language = 'English', marksPerQuestion = 1, poolId } = req.body;

    const prompt = `You are an expert ${subjectName} teacher creating exam questions for ${className}.
${chapterName ? `Chapter: ${chapterName}` : ''}
${topic ? `Topic: ${topic}` : ''}
${sourceText ? `Base the questions ONLY on this source material:\n"""\n${sourceText}\n"""` : ''}

Generate exactly ${count} questions in ${language}.
Difficulty: ${difficulty === 'mixed' ? 'a mix of easy, medium and hard' : difficulty}.
Allowed question types: ${questionTypes.join(', ')}.

Return a JSON array. Each item:
{
  "questionText": string,
  "questionType": one of ${JSON.stringify(questionTypes)},
  "options": [{ "optionId": "a"|"b"|"c"|"d", "text": string, "isCorrect": boolean }]  // ONLY for mcq and true_false (true_false: exactly 2 options "True"/"False"); empty array otherwise
  "correctAnswer": string,   // for short_answer / long_answer / fill_blank: the model answer; for mcq/true_false leave ""
  "marks": ${marksPerQuestion},
  "explanation": string,     // one-line why the answer is correct
  "difficulty": "easy"|"medium"|"hard",
  "tags": string[]           // 1-3 short topic tags
}
For mcq: exactly 4 options with exactly ONE isCorrect=true. Return ONLY the JSON array.`;

    const raw = await generateJson<any[]>({ prompt, temperature: 0.8 }, ctx(req, 'questions'));

    // Validate & normalize — never trust LLM output blindly
    const allowedTypes = new Set(questionTypes);
    const questions: IQuestionPoolItem[] = [];
    for (const q of Array.isArray(raw) ? raw : []) {
      if (!q || typeof q.questionText !== 'string' || !q.questionText.trim()) continue;
      if (!allowedTypes.has(q.questionType)) continue;

      let options: { optionId: string; text: string; isCorrect: boolean }[] = [];
      if (q.questionType === 'mcq' || q.questionType === 'true_false') {
        const optIds = ['a', 'b', 'c', 'd'];
        options = (Array.isArray(q.options) ? q.options : [])
          .slice(0, 4)
          .map((o: any, i: number) => ({
            optionId: optIds[i],
            text: String(o?.text ?? '').slice(0, 500),
            isCorrect: !!o?.isCorrect,
          }))
          .filter((o: any) => o.text);
        const correctCount = options.filter((o) => o.isCorrect).length;
        if (q.questionType === 'mcq' && (options.length !== 4 || correctCount !== 1)) continue;
        if (q.questionType === 'true_false' && (options.length !== 2 || correctCount !== 1)) continue;
      }

      questions.push({
        questionText: String(q.questionText).slice(0, 2000),
        questionType: q.questionType,
        options,
        correctAnswer: typeof q.correctAnswer === 'string' ? q.correctAnswer.slice(0, 2000) : '',
        marks: typeof q.marks === 'number' && q.marks > 0 ? q.marks : marksPerQuestion,
        explanation: typeof q.explanation === 'string' ? q.explanation.slice(0, 1000) : '',
        difficulty: ['easy', 'medium', 'hard'].includes(q.difficulty) ? q.difficulty : 'medium',
        tags: Array.isArray(q.tags) ? q.tags.slice(0, 3).map((t: any) => String(t).slice(0, 40)) : [],
      });
    }

    if (questions.length === 0) {
      return res.status(422).json({ success: false, message: 'AI did not return any valid questions. Please try again.' });
    }

    // Optional: append into an existing question pool (still draft material)
    let savedToPool = false;
    if (poolId && Types.ObjectId.isValid(poolId)) {
      const orgBranch = getOrgBranchFilter(req);
      const pool = await QuestionPool.findOne({ _id: poolId, ...orgBranch });
      if (pool) {
        pool.questions.push(...questions);
        await pool.save();
        savedToPool = true;
      }
    }

    res.json({ success: true, message: `${questions.length} question(s) generated.`, data: { questions, savedToPool } });
  } catch (error: any) {
    console.error('AI questions error:', error);
    res.status(500).json({ success: false, message: 'Question generation failed. Please try again.' });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// 2. Report-card remarks (batch)  →  marks:update
// ─────────────────────────────────────────────────────────────────────────────
const remarksSchema = Joi.object({
  students: Joi.array().items(Joi.object({
    name: Joi.string().required(),
    attendancePct: Joi.number().min(0).max(100).allow(null),
    subjects: Joi.array().items(Joi.object({
      subject: Joi.string().required(),
      mark: Joi.number().allow(null),
      maxMark: Joi.number().required(),
      grade: Joi.string().allow('', null),
    })).min(1).required(),
  })).min(1).max(50).required(),
  tone: Joi.string().valid('encouraging', 'balanced', 'formal').default('encouraging'),
  language: Joi.string().max(40).default('English'),
  maxWords: Joi.number().integer().min(15).max(120).default(40),
});

router.post('/remarks', checkPermission('marks', 'update'), validate(remarksSchema), async (req: AuthenticatedRequest, res) => {
  if (!isAiEnabled()) return aiUnavailable(res);
  try {
    const { students, tone = 'encouraging', language = 'English', maxWords = 40 } = req.body;

    const studentDesc = students.map((s: any, i: number) => {
      const subj = s.subjects.map((x: any) => `${x.subject}: ${x.mark ?? 'AB'}/${x.maxMark}${x.grade ? ` (${x.grade})` : ''}`).join(', ');
      return `${i + 1}. ${s.name} — ${subj}${s.attendancePct != null ? ` — Attendance ${s.attendancePct}%` : ''}`;
    }).join('\n');

    const prompt = `You are a teacher writing report-card remarks. Write a personalised remark (max ${maxWords} words each, in ${language}, ${tone} tone) for each student below. Mention strengths first, then one specific area to improve. Never shame the student; be constructive and specific to their numbers.

STUDENTS:
${studentDesc}

Return ONLY a JSON array: [{ "name": string, "remark": string }] — same order, same names.`;

    const raw = await generateJson<{ name: string; remark: string }[]>({ prompt, temperature: 0.7 }, ctx(req, 'remarks'));

    const byName = new Map((Array.isArray(raw) ? raw : []).map((r) => [String(r.name).trim().toLowerCase(), String(r.remark || '').trim()]));
    const remarks = students.map((s: any) => ({
      name: s.name,
      remark: byName.get(s.name.trim().toLowerCase()) || '',
    }));

    if (remarks.every((r: any) => !r.remark)) {
      return res.status(422).json({ success: false, message: 'AI did not return usable remarks. Please try again.' });
    }

    res.json({ success: true, data: { remarks } });
  } catch (error: any) {
    console.error('AI remarks error:', error);
    res.status(500).json({ success: false, message: 'Remark generation failed. Please try again.' });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// 3. Message / announcement / letter composer  →  communication:create
// ─────────────────────────────────────────────────────────────────────────────
const composeSchema = Joi.object({
  kind: Joi.string().valid('announcement', 'email', 'whatsapp', 'notice', 'letter', 'fee_reminder').required(),
  topic: Joi.string().min(3).max(1000).required(),
  audience: Joi.string().valid('parents', 'students', 'staff', 'all').default('parents'),
  tone: Joi.string().valid('friendly', 'formal', 'urgent', 'celebratory').default('friendly'),
  language: Joi.string().max(40).default('English'),
  points: Joi.array().items(Joi.string().max(300)).max(10).default([]),
  length: Joi.string().valid('short', 'medium', 'long').default('medium'),
  schoolName: Joi.string().max(150).allow('', null),
});

router.post('/compose', checkPermission('communication', 'create'), validate(composeSchema), async (req: AuthenticatedRequest, res) => {
  if (!isAiEnabled()) return aiUnavailable(res);
  try {
    const { kind, topic, audience = 'parents', tone = 'friendly', language = 'English', points = [], length = 'medium', schoolName } = req.body;
    const lengthDesc = { short: '2-3 sentences', medium: '1-2 short paragraphs', long: '3-4 paragraphs' }[length as 'short' | 'medium' | 'long'];

    const kindRules: Record<string, string> = {
      announcement: 'A school announcement. Clear heading-style opening line, then details.',
      email: 'A professional email. Include a "subject" field. Start the body with an appropriate greeting and end with a sign-off placeholder like "Regards, [School Office]".',
      whatsapp: 'A WhatsApp message to parents. Keep it compact, warm, scannable. May use at most 2 tasteful emojis. No markdown headers.',
      notice: 'A formal notice-board notice. Formal register, include a clear title line and date placeholder [DATE].',
      letter: 'A formal letter on school letterhead. Include [DATE], recipient salutation, body, and closing with signature placeholder.',
      fee_reminder: 'A polite fee payment reminder to parents. Respectful, never threatening. Include placeholders [STUDENT_NAME], [AMOUNT], [DUE_DATE] where the specifics go.',
    };

    const prompt = `Write the following for ${schoolName || 'our school'}:
Type: ${kindRules[kind]}
Audience: ${audience}
Topic / purpose: ${topic}
${points.length ? `Must include these points:\n- ${points.join('\n- ')}` : ''}
Tone: ${tone}. Language: ${language}. Length: ${lengthDesc}.

Return ONLY JSON: { "subject": string, "body": string }  ("subject" = subject line or title; for whatsapp use a 3-5 word label).`;

    const draft = await generateJson<{ subject: string; body: string }>({ prompt, temperature: 0.75 }, ctx(req, 'compose'));
    if (!draft?.body) {
      return res.status(422).json({ success: false, message: 'AI did not return a usable draft. Please try again.' });
    }

    res.json({ success: true, data: { subject: String(draft.subject || '').slice(0, 300), body: String(draft.body).slice(0, 8000) } });
  } catch (error: any) {
    console.error('AI compose error:', error);
    res.status(500).json({ success: false, message: 'Draft generation failed. Please try again.' });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// 4. Translate  →  any authenticated user
// ─────────────────────────────────────────────────────────────────────────────
const translateSchema = Joi.object({
  text: Joi.string().min(1).max(8000).required(),
  targetLanguage: Joi.string().min(2).max(40).required(),
});

router.post('/translate', validate(translateSchema), async (req: AuthenticatedRequest, res) => {
  if (!isAiEnabled()) return aiUnavailable(res);
  try {
    const { text, targetLanguage } = req.body;
    const out = await generateText({
      prompt: `Translate the following text to ${targetLanguage}. Keep placeholders like [STUDENT_NAME] unchanged. Keep the formatting/line breaks. Return ONLY the translation, nothing else.\n\n${text}`,
      temperature: 0.3,
    }, ctx(req, 'translate'));
    res.json({ success: true, data: { text: out.trim() } });
  } catch (error: any) {
    console.error('AI translate error:', error);
    res.status(500).json({ success: false, message: 'Translation failed. Please try again.' });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// 5. Homework generator  →  homework:create
// ─────────────────────────────────────────────────────────────────────────────
const homeworkSchema = Joi.object({
  className: Joi.string().min(1).max(100).required(),
  subjectName: Joi.string().min(1).max(100).required(),
  topic: Joi.string().min(2).max(500).required(),
  difficulty: Joi.string().valid('easy', 'medium', 'hard').default('medium'),
  language: Joi.string().max(40).default('English'),
});

router.post('/homework', checkPermission('homework', 'create'), validate(homeworkSchema), async (req: AuthenticatedRequest, res) => {
  if (!isAiEnabled()) return aiUnavailable(res);
  try {
    const { className, subjectName, topic, difficulty = 'medium', language = 'English' } = req.body;
    const draft = await generateJson<{ title: string; description: string }>({
      prompt: `Create a homework assignment for ${className} ${subjectName} on the topic "${topic}".
Difficulty: ${difficulty}. Language: ${language}.
The description should contain 3-6 numbered tasks/questions a student can complete at home in 30-45 minutes, written directly TO the student.
Return ONLY JSON: { "title": string (max 80 chars), "description": string (max 1500 chars, plain text with numbered lines) }`,
      temperature: 0.8,
    }, ctx(req, 'homework'));

    if (!draft?.title || !draft?.description) {
      return res.status(422).json({ success: false, message: 'AI did not return a usable homework draft. Please try again.' });
    }
    res.json({ success: true, data: { title: String(draft.title).slice(0, 200), description: String(draft.description).slice(0, 2000) } });
  } catch (error: any) {
    console.error('AI homework error:', error);
    res.status(500).json({ success: false, message: 'Homework generation failed. Please try again.' });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// 6. Help assistant (RAG over HelpArticle)  →  any authenticated user
// ─────────────────────────────────────────────────────────────────────────────
const helpAskSchema = Joi.object({
  question: Joi.string().min(3).max(500).required(),
});

router.post('/help/ask', validate(helpAskSchema), async (req: AuthenticatedRequest, res) => {
  if (!isAiEnabled()) return aiUnavailable(res);
  try {
    const { question } = req.body;

    // Lightweight retrieval: keyword match over published help articles
    const terms = String(question).toLowerCase().split(/\W+/).filter((w: string) => w.length > 2).slice(0, 8);
    const rx = terms.length ? new RegExp(terms.join('|'), 'i') : /./;
    const articles = await HelpArticle.find({
      status: 'published',
      $or: [{ title: rx }, { summary: rx }, { tags: rx }, { content: rx }],
    }).limit(5).select('title slug summary content').lean();

    const contextBlock = articles.map((a, i) =>
      `[${i + 1}] "${a.title}" (slug: ${a.slug})\n${a.summary}\n${String(a.content || '').slice(0, 2500)}`
    ).join('\n\n---\n\n');

    const answer = await generateText({
      system: 'You are the in-app help assistant for CampusWise, a campus management system. Answer ONLY from the provided help articles. If the articles do not cover the question, say you don\'t have documentation on that and suggest contacting the administrator. Be concise (under 150 words) and give numbered steps when explaining a procedure. Reference articles as [1], [2]...',
      prompt: `HELP ARTICLES:\n${contextBlock || '(no matching articles found)'}\n\nUSER QUESTION: ${question}`,
      temperature: 0.2,
    }, ctx(req, 'help_ask'));

    res.json({
      success: true,
      data: {
        answer: answer.trim(),
        sources: articles.map((a) => ({ title: a.title, slug: a.slug })),
      },
    });
  } catch (error: any) {
    console.error('AI help ask error:', error);
    res.status(500).json({ success: false, message: 'Could not answer right now. Please try again.' });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// 7. At-risk student early warning  →  students:read
//    Rules-based scoring (works WITHOUT AI) + optional AI narrative.
// ─────────────────────────────────────────────────────────────────────────────
const atRiskSchema = Joi.object({
  classId: Joi.string().allow('', null),
  days: Joi.number().integer().min(14).max(180).default(60),
  limit: Joi.number().integer().min(5).max(30).default(12),
});

router.post('/at-risk', checkPermission('students', 'read'), validate(atRiskSchema), async (req: AuthenticatedRequest, res) => {
  try {
    const { classId, days = 60, limit = 12 } = req.body;
    const orgBranch = getOrgBranchFilter(req);
    const cutoff = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

    const studentFilter: any = { ...orgBranch, status: 'active' };
    if (classId && Types.ObjectId.isValid(classId)) studentFilter.classId = new Types.ObjectId(classId);
    const students = await Student.find(studentFilter).select('name admissionNo class section classId').limit(1000).lean();
    if (students.length === 0) {
      return res.json({ success: true, data: { students: [], summary: 'No active students found for this selection.' } });
    }

    // Attendance aggregation
    const attFilter: any = { ...orgBranch, date: { $gte: cutoff } };
    if (classId && Types.ObjectId.isValid(classId)) attFilter.classId = new Types.ObjectId(classId);
    const attendanceDocs = await Attendance.find(attFilter).select('records').lean();
    const attTotals = new Map<string, { present: number; total: number }>();
    for (const doc of attendanceDocs) {
      for (const r of doc.records || []) {
        const sid = String(r.studentId);
        const t = attTotals.get(sid) || { present: 0, total: 0 };
        t.total += 1;
        if (r.status === 'present' || r.status === 'late' || r.status === 'half_day') t.present += r.status === 'present' ? 1 : 0.5;
        attTotals.set(sid, t);
      }
    }

    // Marks aggregation (recent mark sheets)
    const msFilter: any = { ...orgBranch };
    if (classId && Types.ObjectId.isValid(classId)) msFilter.classId = new Types.ObjectId(classId);
    const sheets = await MarkSheet.find(msFilter).sort({ createdAt: -1 }).limit(40).select('entries maxMark subjectName').lean();
    const markTotals = new Map<string, { pctSum: number; count: number; weak: string[] }>();
    for (const sheet of sheets) {
      for (const e of sheet.entries || []) {
        if (e.mark == null || !sheet.maxMark) continue;
        const sid = String(e.studentId);
        const pct = (e.mark / sheet.maxMark) * 100;
        const t = markTotals.get(sid) || { pctSum: 0, count: 0, weak: [] };
        t.pctSum += pct;
        t.count += 1;
        if (pct < 40 && t.weak.length < 3 && !t.weak.includes(sheet.subjectName)) t.weak.push(sheet.subjectName);
        markTotals.set(sid, t);
      }
    }

    // Score each student (0-100, higher = more risk)
    const scored = students.map((s) => {
      const sid = String(s._id);
      const att = attTotals.get(sid);
      const attendancePct = att && att.total > 0 ? Math.round((att.present / att.total) * 100) : null;
      const mk = markTotals.get(sid);
      const avgMarksPct = mk && mk.count > 0 ? Math.round(mk.pctSum / mk.count) : null;

      let score = 0;
      const reasons: string[] = [];
      if (attendancePct != null) {
        if (attendancePct < 60) { score += 50; reasons.push(`Very low attendance (${attendancePct}%)`); }
        else if (attendancePct < 75) { score += 30; reasons.push(`Low attendance (${attendancePct}%)`); }
        else if (attendancePct < 85) { score += 10; }
      }
      if (avgMarksPct != null) {
        if (avgMarksPct < 35) { score += 50; reasons.push(`Failing average marks (${avgMarksPct}%)`); }
        else if (avgMarksPct < 50) { score += 30; reasons.push(`Weak average marks (${avgMarksPct}%)`); }
        else if (avgMarksPct < 60) { score += 10; }
      }
      if (mk?.weak.length) reasons.push(`Struggling in: ${mk.weak.join(', ')}`);

      return {
        studentId: sid,
        name: s.name,
        admissionNo: s.admissionNo,
        className: (s as any).class,
        section: (s as any).section,
        attendancePct,
        avgMarksPct,
        riskScore: Math.min(100, score),
        reasons,
      };
    }).filter((s) => s.riskScore >= 30)
      .sort((a, b) => b.riskScore - a.riskScore)
      .slice(0, limit);

    // Optional AI narrative
    let summary = `${scored.length} student(s) flagged from ${students.length} active students (last ${days} days). Scoring: attendance below 75% and average marks below 50% carry the most weight.`;
    if (isAiEnabled() && scored.length > 0) {
      try {
        const listDesc = scored.map((s) => `- ${s.name} (${s.className}${s.section ? '-' + s.section : ''}): attendance ${s.attendancePct ?? 'n/a'}%, avg marks ${s.avgMarksPct ?? 'n/a'}%`).join('\n');
        summary = (await generateText({
          prompt: `You are an academic counsellor. In under 120 words, summarise the key patterns in this at-risk student list and suggest 2-3 concrete intervention actions for the school. Do not list every student.\n\n${listDesc}`,
          temperature: 0.4,
        }, ctx(req, 'at_risk'))).trim();
      } catch { /* keep rule-based summary */ }
    }

    res.json({ success: true, data: { students: scored, summary, aiNarrative: isAiEnabled() } });
  } catch (error: any) {
    console.error('AI at-risk error:', error);
    res.status(500).json({ success: false, message: 'At-risk analysis failed. Please try again.' });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// 8. Subjective answer grading assist  →  lms:update
// ─────────────────────────────────────────────────────────────────────────────
const gradeAssistSchema = Joi.object({
  question: Joi.string().min(3).max(3000).required(),
  modelAnswer: Joi.string().max(5000).allow('', null),
  rubric: Joi.string().max(2000).allow('', null),
  maxMarks: Joi.number().min(0.5).max(100).required(),
  studentAnswer: Joi.string().min(1).max(10000).required(),
});

router.post('/grade-assist', checkPermission('lms', 'update'), validate(gradeAssistSchema), async (req: AuthenticatedRequest, res) => {
  if (!isAiEnabled()) return aiUnavailable(res);
  try {
    const { question, modelAnswer, rubric, maxMarks, studentAnswer } = req.body;
    const result = await generateJson<{ suggestedMarks: number; feedback: string; reasoning: string }>({
      model: AI_MODELS.reasoning,
      temperature: 0.2,
      prompt: `You are assisting a teacher with grading. Suggest a fair score — the TEACHER makes the final decision.

QUESTION (max marks ${maxMarks}):
${question}
${modelAnswer ? `\nMODEL ANSWER:\n${modelAnswer}` : ''}
${rubric ? `\nRUBRIC:\n${rubric}` : ''}

STUDENT ANSWER:
"""
${studentAnswer}
"""

Score strictly against the question${modelAnswer ? ' and model answer' : ''}${rubric ? ' and rubric' : ''}. Partial credit is allowed.
Return ONLY JSON: { "suggestedMarks": number (0 to ${maxMarks}, may use .5 steps), "feedback": string (2-3 sentences FOR THE STUDENT), "reasoning": string (1-2 sentences FOR THE TEACHER explaining the score) }`,
    }, ctx(req, 'grade_assist'));

    const marks = Math.max(0, Math.min(Number(result?.suggestedMarks) || 0, maxMarks));
    res.json({
      success: true,
      data: {
        suggestedMarks: marks,
        feedback: String(result?.feedback || '').slice(0, 1500),
        reasoning: String(result?.reasoning || '').slice(0, 1000),
      },
    });
  } catch (error: any) {
    console.error('AI grade-assist error:', error);
    res.status(500).json({ success: false, message: 'Grading assistance failed. Please try again.' });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// 9. Document OCR (admissions)  →  admissions:create
// ─────────────────────────────────────────────────────────────────────────────
const ocrSchema = Joi.object({
  image: Joi.string().min(50).max(9_000_000).required(), // base64 or data URL
  mimeType: Joi.string().valid('image/jpeg', 'image/png', 'image/webp').default('image/jpeg'),
});

router.post('/ocr', checkPermission('admissions', 'create'), validate(ocrSchema), async (req: AuthenticatedRequest, res) => {
  if (!isAiEnabled()) return aiUnavailable(res);
  try {
    let { image, mimeType = 'image/jpeg' } = req.body;
    const dataUrlMatch = String(image).match(/^data:(image\/[a-z+]+);base64,(.+)$/);
    if (dataUrlMatch) {
      mimeType = dataUrlMatch[1];
      image = dataUrlMatch[2];
    }

    const extracted = await generateJson<any>({
      model: AI_MODELS.vision,
      temperature: 0.1,
      image: { data: image, mimeType },
      prompt: `This is a document submitted for school admission in India (birth certificate, transfer certificate, report card, ID, etc).
Extract whatever fields are present. Use null for anything not visible. Dates as YYYY-MM-DD.
Return ONLY JSON:
{
  "docType": string,            // your best guess: "birth_certificate" | "transfer_certificate" | "report_card" | "id_card" | "other"
  "applicantName": string|null,
  "dateOfBirth": string|null,
  "gender": "male"|"female"|"other"|null,
  "fatherName": string|null,
  "motherName": string|null,
  "guardianName": string|null,
  "address": string|null,
  "phone": string|null,
  "email": string|null,
  "previousSchool": string|null,
  "classApplyingFor": string|null,
  "confidenceNote": string      // one line about how legible the document was
}`,
    }, ctx(req, 'ocr'));

    res.json({ success: true, data: { extracted } });
  } catch (error: any) {
    console.error('AI OCR error:', error);
    res.status(500).json({ success: false, message: 'Document extraction failed. Please try a clearer image.' });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// 10. Natural-language analytics  →  reports:read
//     LLM picks a WHITELISTED intent + params; we run the safe aggregation.
// ─────────────────────────────────────────────────────────────────────────────
const analyticsSchema = Joi.object({
  question: Joi.string().min(3).max(400).required(),
});

router.post('/analytics', checkPermission('reports', 'read'), validate(analyticsSchema), async (req: AuthenticatedRequest, res) => {
  if (!isAiEnabled()) return aiUnavailable(res);
  try {
    const { question } = req.body;
    const orgBranch = getOrgBranchFilter(req);

    // Step 1: map the question onto a whitelisted intent (never raw queries)
    const spec = await generateJson<AnalyticsIntent & { unsupported?: boolean }>({
      temperature: 0,
      prompt: `Map the user's question to ONE of these report intents (JSON):
1 { "intent": "fee_collection", "groupBy": "month"|"class"|"method", "months": 1-24 }
2 { "intent": "expenses", "groupBy": "category"|"month", "months": 1-24 }
3 { "intent": "income", "groupBy": "category"|"month", "months": 1-24 }
4 { "intent": "student_count", "groupBy": "class"|"gender"|"status" }
5 { "intent": "attendance_rate", "months": 1-24 }
6 { "intent": "admissions_pipeline" }
If none fits, return { "unsupported": true }.

QUESTION: "${question}"
Return ONLY the JSON object.`,
    }, ctx(req, 'analytics'));

    if (!spec || (spec as any).unsupported || !['fee_collection', 'expenses', 'income', 'student_count', 'attendance_rate', 'admissions_pipeline'].includes((spec as any).intent)) {
      return res.json({
        success: true,
        data: {
          answer: 'I can currently answer questions about: fee collection, expenses, income, student counts, attendance rates and the admissions pipeline. Try e.g. "fee collection by class this term" or "expenses by category last 3 months".',
          rows: [], title: null, intent: null,
        },
      });
    }

    // Step 2: run the safe, whitelisted aggregation
    const { rows, title } = await runAnalyticsIntent(spec as AnalyticsIntent, orgBranch);

    // Step 3: summarize the numbers
    let answer = `${title}: ${rows.length} row(s).`;
    try {
      answer = (await generateText({
        temperature: 0.3,
        prompt: `User asked: "${question}"\nReport: ${title}\nData (JSON): ${JSON.stringify(rows).slice(0, 6000)}\n\nAnswer the user's question in under 100 words using ONLY this data. Mention the biggest/most notable figures with their values (₹ for money). If data is empty, say there's no data for that period.`,
      }, ctx(req, 'analytics_summary'))).trim();
    } catch { /* keep fallback answer */ }

    res.json({ success: true, data: { answer, rows, title, intent: (spec as any).intent } });
  } catch (error: any) {
    console.error('AI analytics error:', error);
    res.status(500).json({ success: false, message: 'Analytics query failed. Please try again.' });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// 11. Lesson content generator  →  lms:create
// ─────────────────────────────────────────────────────────────────────────────
const lessonContentSchema = Joi.object({
  subjectName: Joi.string().min(1).max(100).required(),
  className: Joi.string().min(1).max(100).required(),
  chapterName: Joi.string().max(200).allow('', null),
  topic: Joi.string().min(2).max(500).required(),
  contentType: Joi.string().valid('notes', 'summary', 'flashcards', 'lesson_plan', 'worksheet').default('notes'),
  language: Joi.string().max(40).default('English'),
});

router.post('/lesson-content', checkPermission('lms', 'create'), validate(lessonContentSchema), async (req: AuthenticatedRequest, res) => {
  if (!isAiEnabled()) return aiUnavailable(res);
  try {
    const { subjectName, className, chapterName, topic, contentType = 'notes', language = 'English' } = req.body;
    const typeRules: Record<string, string> = {
      notes: 'Structured study notes with headings, short paragraphs and bullet points. Include key definitions and 2-3 examples.',
      summary: 'A concise revision summary (max 400 words) with the most important points as bullets.',
      flashcards: '10-15 flashcards as "Q:" and "A:" pairs, each on its own lines.',
      lesson_plan: 'A 40-minute lesson plan: objectives, materials, warm-up (5m), instruction (15m), activity (15m), assessment & wrap-up (5m).',
      worksheet: 'A practice worksheet with 8-12 questions of increasing difficulty (no answers).',
    };
    const draft = await generateJson<{ title: string; content: string }>({
      temperature: 0.7,
      prompt: `Create teaching material for ${className} ${subjectName}${chapterName ? `, chapter "${chapterName}"` : ''}, topic: "${topic}".
Format: ${typeRules[contentType]}
Language: ${language}. Use Markdown formatting.
Return ONLY JSON: { "title": string, "content": string (markdown) }`,
    }, ctx(req, 'lesson_content'));

    if (!draft?.content) {
      return res.status(422).json({ success: false, message: 'AI did not return usable content. Please try again.' });
    }
    res.json({ success: true, data: { title: String(draft.title || topic).slice(0, 200), content: String(draft.content).slice(0, 20000) } });
  } catch (error: any) {
    console.error('AI lesson content error:', error);
    res.status(500).json({ success: false, message: 'Content generation failed. Please try again.' });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// 12. Substitute teacher suggestions  →  timetable:update
//     Algorithmic free-slot detection + optional AI ranking.
// ─────────────────────────────────────────────────────────────────────────────
const substituteSchema = Joi.object({
  staffId: Joi.string().required(),
  dayOfWeek: Joi.number().integer().min(0).max(6).required(),
});

router.post('/substitutes', checkPermission('timetable', 'update'), validate(substituteSchema), async (req: AuthenticatedRequest, res) => {
  try {
    const { staffId, dayOfWeek } = req.body;
    const orgBranch = getOrgBranchFilter(req);

    const timetables = await Timetable.find({ ...orgBranch, status: 'active' })
      .populate('classId', 'name')
      .populate('divisionId', 'name')
      .select('entries classId divisionId')
      .lean();

    // Slots the absent teacher covers that day
    const slotsToCover: Array<{ slotNumber: number; subjectName: string; className: string; divisionName: string }> = [];
    // Busy map for every teacher that day: staffId → set of slotNumbers
    const busy = new Map<string, Set<number>>();
    for (const tt of timetables) {
      for (const e of (tt as any).entries || []) {
        if (e.dayOfWeek !== dayOfWeek) continue;
        const sid = String(e.staffId);
        if (!busy.has(sid)) busy.set(sid, new Set());
        busy.get(sid)!.add(e.slotNumber);
        if (sid === staffId) {
          slotsToCover.push({
            slotNumber: e.slotNumber,
            subjectName: e.subjectName,
            className: (tt as any).classId?.name || '',
            divisionName: (tt as any).divisionId?.name || '',
          });
        }
      }
    }

    if (slotsToCover.length === 0) {
      return res.json({ success: true, data: { slots: [], summary: 'This teacher has no periods scheduled on the selected day.' } });
    }

    // Candidate teachers: active teaching staff in scope, excluding the absentee
    const teachers = await Staff.find({ ...orgBranch, status: 'active' }).select('name designation department').limit(300).lean();
    const candidates = teachers.filter((t) => String(t._id) !== staffId);

    const slots = slotsToCover
      .sort((a, b) => a.slotNumber - b.slotNumber)
      .map((slot) => ({
        ...slot,
        candidates: candidates
          .filter((t) => !(busy.get(String(t._id))?.has(slot.slotNumber)))
          .slice(0, 8)
          .map((t) => ({ staffId: String(t._id), name: t.name, designation: (t as any).designation || '', department: (t as any).department || '' })),
      }));

    // Optional AI ranking note
    let summary = `Found free staff for ${slots.filter((s) => s.candidates.length > 0).length}/${slots.length} period(s). Candidates are staff with no scheduled period at that slot.`;
    if (isAiEnabled()) {
      try {
        summary = (await generateText({
          temperature: 0.3,
          prompt: `A teacher is absent. For each period below, recommend which free staff member is the best substitute (prefer matching department/subject expertise) in under 120 words total.\n\n${JSON.stringify(slots).slice(0, 6000)}`,
        }, ctx(req, 'substitutes'))).trim();
      } catch { /* keep algorithmic summary */ }
    }

    res.json({ success: true, data: { slots, summary } });
  } catch (error: any) {
    console.error('AI substitutes error:', error);
    res.status(500).json({ success: false, message: 'Substitute suggestion failed. Please try again.' });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// 13. Accounting anomaly detection  →  accounting:read
//     Statistical rules (works WITHOUT AI) + optional AI commentary.
// ─────────────────────────────────────────────────────────────────────────────
const anomaliesSchema = Joi.object({
  days: Joi.number().integer().min(7).max(365).default(90),
});

router.post('/accounting/anomalies', checkPermission('accounting', 'read'), validate(anomaliesSchema), async (req: AuthenticatedRequest, res) => {
  try {
    const { days = 90 } = req.body;
    const orgBranch = getOrgBranchFilter(req);
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

    const expenses = await Expense.find({ ...orgBranch, date: { $gte: since } })
      .select('voucherNo date category description amount paymentMethod')
      .sort({ date: -1 }).limit(2000).lean();

    const anomalies: Array<{ type: string; severity: 'high' | 'medium' | 'low'; description: string; items: any[] }> = [];

    // Rule 1: potential duplicates — same category + same amount within 3 days
    const seen = new Map<string, any[]>();
    for (const e of expenses) {
      const key = `${e.category}|${e.amount}`;
      if (!seen.has(key)) seen.set(key, []);
      seen.get(key)!.push(e);
    }
    for (const [, group] of seen) {
      if (group.length < 2) continue;
      group.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
      for (let i = 1; i < group.length; i++) {
        const gap = Math.abs(new Date(group[i].date).getTime() - new Date(group[i - 1].date).getTime());
        if (gap <= 3 * 24 * 60 * 60 * 1000) {
          anomalies.push({
            type: 'possible_duplicate',
            severity: 'high',
            description: `Two "${group[i].category}" expenses of ₹${group[i].amount} within 3 days (${group[i - 1].voucherNo} & ${group[i].voucherNo}).`,
            items: [group[i - 1], group[i]],
          });
          break; // one alert per group is enough
        }
      }
    }

    // Rule 2: outliers — amount > mean + 3σ within its category (needs ≥ 5 samples)
    const byCat = new Map<string, any[]>();
    for (const e of expenses) {
      if (!byCat.has(e.category)) byCat.set(e.category, []);
      byCat.get(e.category)!.push(e);
    }
    for (const [cat, items] of byCat) {
      if (items.length < 5) continue;
      const amounts = items.map((i) => i.amount);
      const mean = amounts.reduce((a, b) => a + b, 0) / amounts.length;
      const std = Math.sqrt(amounts.reduce((a, b) => a + (b - mean) ** 2, 0) / amounts.length);
      if (std === 0) continue;
      for (const item of items) {
        if (item.amount > mean + 3 * std && item.amount > 1000) {
          anomalies.push({
            type: 'amount_outlier',
            severity: 'medium',
            description: `"${cat}" expense ${item.voucherNo} of ₹${item.amount} is far above the category average (₹${Math.round(mean)}).`,
            items: [item],
          });
        }
      }
    }

    const top = anomalies.slice(0, 20);
    let summary = top.length === 0
      ? `No anomalies detected across ${expenses.length} expenses in the last ${days} days.`
      : `${top.length} potential anomalie(s) found across ${expenses.length} expenses in the last ${days} days. Review duplicates first.`;
    if (isAiEnabled() && top.length > 0) {
      try {
        summary = (await generateText({
          temperature: 0.3,
          prompt: `You are an internal auditor. Summarise these expense anomalies for a school administrator in under 100 words, ordered by importance, with a recommended next step:\n${JSON.stringify(top.map((t) => ({ type: t.type, description: t.description }))).slice(0, 5000)}`,
        }, ctx(req, 'anomalies'))).trim();
      } catch { /* keep rule-based summary */ }
    }

    res.json({ success: true, data: { anomalies: top, summary, scanned: expenses.length } });
  } catch (error: any) {
    console.error('AI anomalies error:', error);
    res.status(500).json({ success: false, message: 'Anomaly scan failed. Please try again.' });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// 14. Website content writer  →  admins only
// ─────────────────────────────────────────────────────────────────────────────
const websiteContentSchema = Joi.object({
  section: Joi.string().valid('hero', 'about', 'admissions', 'academics', 'facilities', 'custom').required(),
  schoolName: Joi.string().min(2).max(150).required(),
  points: Joi.array().items(Joi.string().max(300)).max(10).default([]),
  tone: Joi.string().valid('warm', 'professional', 'aspirational').default('aspirational'),
  wordCount: Joi.number().integer().min(30).max(500).default(120),
  customBrief: Joi.string().max(1000).allow('', null),
});

router.post('/website-content', authorize('platform_admin', 'org_admin', 'branch_admin'), validate(websiteContentSchema), async (req: AuthenticatedRequest, res) => {
  if (!isAiEnabled()) return aiUnavailable(res);
  try {
    const { section, schoolName, points = [], tone = 'aspirational', wordCount = 120, customBrief } = req.body;
    const sectionDesc: Record<string, string> = {
      hero: 'a homepage hero headline (max 10 words) plus a 1-2 sentence supporting line',
      about: 'an "About Us" section',
      admissions: 'an admissions invitation section encouraging parents to apply',
      academics: 'an academics/curriculum overview section',
      facilities: 'a campus facilities overview section',
      custom: customBrief || 'a website section',
    };
    const draft = await generateJson<{ heading: string; content: string }>({
      temperature: 0.8,
      prompt: `Write website copy for "${schoolName}" — ${sectionDesc[section]}.
${points.length ? `Include these points:\n- ${points.join('\n- ')}` : ''}
Tone: ${tone}. Around ${wordCount} words. No clichés like "nurturing young minds". Concrete and confident.
Return ONLY JSON: { "heading": string, "content": string }`,
    }, ctx(req, 'website_content'));

    if (!draft?.content) {
      return res.status(422).json({ success: false, message: 'AI did not return usable copy. Please try again.' });
    }
    res.json({ success: true, data: { heading: String(draft.heading || '').slice(0, 200), content: String(draft.content).slice(0, 5000) } });
  } catch (error: any) {
    console.error('AI website content error:', error);
    res.status(500).json({ success: false, message: 'Copy generation failed. Please try again.' });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// 15. Copilot — agentic chat assistant (tools are permission-filtered per user)
// ─────────────────────────────────────────────────────────────────────────────
const copilotSchema = Joi.object({
  messages: Joi.array().items(Joi.object({
    role: Joi.string().valid('user', 'assistant').required(),
    content: Joi.string().min(1).max(4000).required(),
  })).min(1).max(24).required(),
  route: Joi.string().max(200).allow('', null),
});

router.post('/copilot', validate(copilotSchema), async (req: AuthenticatedRequest, res) => {
  if (!isAiEnabled()) return aiUnavailable(res);
  try {
    const { messages, route } = req.body as { messages: CopilotMessage[]; route?: string };
    const result = await runCopilotAgent({
      user: req.user as any,
      orgBranch: getOrgBranchFilter(req),
      messages,
      route,
      ctx: ctx(req, 'copilot'),
    });
    res.json({ success: true, data: result });
  } catch (error: any) {
    console.error('AI copilot error:', error);
    res.status(500).json({ success: false, message: 'Copilot could not respond right now. Please try again.' });
  }
});

export default router;
