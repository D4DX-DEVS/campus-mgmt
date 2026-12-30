/**
 * copilotAgent — agentic "Ask Copilot" assistant for the whole app.
 *
 * Design:
 *  - One chat endpoint; the model gets a PERMISSION-FILTERED set of tools, so a
 *    user can only ever reach data/actions their RBAC permissions allow.
 *  - Server-side tools are whitelisted lookups (no raw queries, org/branch scoped).
 *  - `navigate` is a client-side action: the agent proposes it, the frontend
 *    renders a button — nothing is executed without the user clicking.
 *  - Replies in the user's language; usage logged to AiUsageLog (feature 'copilot').
 */
import { SchemaType, type FunctionDeclaration, type Content, type Part } from '@google/generative-ai';
import { getGeminiClient } from '../config/gemini';
import { AI_MODELS, AiCallContext } from './aiService';
import { AiUsageLog } from '../models/AiUsageLog';
import { Student } from '../models/Student';
import { Attendance } from '../models/Attendance';
import { HelpArticle } from '../models/HelpArticle';
import { AnalyticsIntent, ANALYTICS_INTENTS, runAnalyticsIntent } from './analyticsIntents';

// ── Types ────────────────────────────────────────────────────────────────────

export interface CopilotMessage { role: 'user' | 'assistant'; content: string }
export interface CopilotAction { type: 'navigate'; path: string; label: string }
export interface CopilotResult { reply: string; actions: CopilotAction[]; toolsUsed: string[] }

interface CopilotUser {
  _id: any;
  name?: string;
  role: string;
  permissions?: { module: string; actions: string[] }[];
}

interface RunArgs {
  user: CopilotUser;
  orgBranch: any;
  messages: CopilotMessage[];
  route?: string | null;
  ctx: AiCallContext;
}

// ── Permission helpers (mirror middleware/auth checkPermission) ──────────────

const ADMIN_ROLES = ['platform_admin', 'org_admin', 'branch_admin'];

function userCan(user: CopilotUser, module: string, action: 'create' | 'read' | 'update' | 'delete' = 'read'): boolean {
  if (ADMIN_ROLES.includes(user.role)) return true;
  return (user.permissions || []).some((p) => p.module === module && p.actions.includes(action));
}

// ── Route catalog for the navigate tool (mirrors AppLayout sidebar gating) ───

interface RouteEntry {
  path: string;
  label: string;
  module?: string;
  action?: 'create' | 'read' | 'update' | 'delete';
  roles?: string[];
}

const ROUTE_CATALOG: RouteEntry[] = [
  { path: '/dashboard', label: 'Dashboard' },
  { path: '/announcements', label: 'Announcements' },
  { path: '/ai-studio', label: 'AI Studio', module: 'ai' },
  { path: '/students', label: 'Students', module: 'students' },
  { path: '/staff', label: 'Staff', module: 'staff' },
  { path: '/classes', label: 'Classes', module: 'classes' },
  { path: '/subjects', label: 'Subjects', module: 'classes' },
  { path: '/divisions', label: 'Divisions', module: 'divisions' },
  { path: '/attendance', label: 'Mark Attendance', module: 'attendance' },
  { path: '/attendance-report', label: 'Attendance Report', module: 'attendance' },
  { path: '/leave-requests', label: 'Leave Requests', module: 'leave_requests' },
  { path: '/homework', label: 'Homework', module: 'homework' },
  { path: '/exams', label: 'Exams', module: 'exams' },
  { path: '/mark-entry', label: 'Mark Entry', module: 'marks' },
  { path: '/exam-score', label: 'Exam Scores', module: 'marks' },
  { path: '/progress-card', label: 'Progress Cards', module: 'marks' },
  { path: '/timetable', label: 'Timetable', module: 'timetable', action: 'update' },
  { path: '/lms/chapters', label: 'LMS Chapters', module: 'lms' },
  { path: '/lms/content-library', label: 'LMS Content Library', module: 'lms' },
  { path: '/lms/assessments', label: 'LMS Assessments', module: 'lms' },
  { path: '/fees', label: 'Fee Management', module: 'fees' },
  { path: '/fee-structures', label: 'Fee Structures', module: 'fees' },
  { path: '/payroll', label: 'Payroll', module: 'payroll' },
  { path: '/expenses', label: 'Expenses', module: 'expenses' },
  { path: '/income', label: 'Income', module: 'income' },
  { path: '/accounting/accounts', label: 'Accounts', module: 'accounting' },
  { path: '/accounting/daybook', label: 'Day Book', module: 'accounting' },
  { path: '/accounting/ledger', label: 'Ledger', module: 'accounting' },
  { path: '/accounting/balance-sheet', label: 'Balance Sheet', module: 'accounting' },
  { path: '/reports', label: 'Reports', module: 'reports' },
  { path: '/admissions', label: 'Admissions', module: 'admissions' },
  { path: '/forms', label: 'Forms & Leads', module: 'admissions' },
  { path: '/transport-routes', label: 'Transport Routes', module: 'transport_routes' },
  { path: '/hostel', label: 'Hostel', module: 'hostel' },
  { path: '/library', label: 'Library', module: 'library' },
  { path: '/inventory', label: 'Inventory & Assets', module: 'inventory' },
  { path: '/communication', label: 'Communication', module: 'communication' },
  { path: '/user-access', label: 'User Access', roles: ['platform_admin', 'org_admin', 'branch_admin'] },
  { path: '/roles', label: 'Roles & Permissions', roles: ['platform_admin', 'org_admin'] },
  { path: '/help', label: 'Help Center' },
];

function allowedRoutes(user: CopilotUser): RouteEntry[] {
  return ROUTE_CATALOG.filter((r) => {
    if (r.roles && !r.roles.includes(user.role)) return false;
    if (r.module && !userCan(user, r.module, r.action || 'read')) return false;
    return true;
  });
}

// ── Tool declarations + executors (built per user) ──────────────────────────

type ToolExecutor = (args: any) => Promise<any>;

function buildTools(user: CopilotUser, orgBranch: any, actions: CopilotAction[]) {
  const declarations: FunctionDeclaration[] = [];
  const executors: Record<string, ToolExecutor> = {};
  const routes = allowedRoutes(user);

  // navigate — always available, but path enum is permission-filtered
  declarations.push({
    name: 'navigate',
    description: 'Offer the user a button that opens a page of the app. Use whenever the user wants to go somewhere or perform a task that lives on a specific page.',
    parameters: {
      type: SchemaType.OBJECT,
      properties: {
        path: { type: SchemaType.STRING, format: 'enum', enum: routes.map((r) => r.path), description: 'Route to open' } as any,
      },
      required: ['path'],
    },
  });
  executors.navigate = async ({ path }) => {
    const entry = routes.find((r) => r.path === path);
    if (!entry) return { error: 'You do not have access to that page.' };
    if (!actions.some((a) => a.type === 'navigate' && a.path === entry.path)) {
      actions.push({ type: 'navigate', path: entry.path, label: entry.label });
    }
    return { ok: true, opened: entry.label, note: 'A button to open this page is now shown to the user.' };
  };

  // search_help_articles — everyone
  declarations.push({
    name: 'search_help_articles',
    description: 'Search the CampusWise help documentation. Use for any "how do I…" question about using the app.',
    parameters: {
      type: SchemaType.OBJECT,
      properties: { query: { type: SchemaType.STRING, description: 'Keywords to search for' } },
      required: ['query'],
    },
  });
  executors.search_help_articles = async ({ query }) => {
    const terms = String(query || '').toLowerCase().split(/\W+/).filter((w) => w.length > 2).slice(0, 8);
    const rx = terms.length ? new RegExp(terms.join('|'), 'i') : /./;
    const articles = await HelpArticle.find({
      status: 'published',
      $or: [{ title: rx }, { summary: rx }, { tags: rx }, { content: rx }],
    }).limit(4).select('title slug summary content').lean();
    return {
      articles: articles.map((a) => ({
        title: a.title,
        slug: a.slug,
        summary: a.summary,
        content: String(a.content || '').slice(0, 2000),
      })),
    };
  };

  // query_analytics — reports:read
  if (userCan(user, 'reports', 'read')) {
    declarations.push({
      name: 'query_analytics',
      description: 'Run a whitelisted school-data report. Intents: fee_collection (groupBy month|class|method), expenses (category|month), income (category|month), student_count (class|gender|status), attendance_rate (monthly), admissions_pipeline.',
      parameters: {
        type: SchemaType.OBJECT,
        properties: {
          intent: { type: SchemaType.STRING, format: 'enum', enum: [...ANALYTICS_INTENTS], description: 'Which report to run' } as any,
          groupBy: { type: SchemaType.STRING, description: 'Grouping for the chosen intent (see intent description)' },
          months: { type: SchemaType.NUMBER, description: 'How many months back (1-24, default 6)' },
        },
        required: ['intent'],
      },
    });
    executors.query_analytics = async (args) => {
      const intent = String(args?.intent || '');
      if (!ANALYTICS_INTENTS.includes(intent as any)) return { error: 'Unsupported report intent.' };
      const spec = { intent, groupBy: args?.groupBy, months: args?.months } as AnalyticsIntent;
      const { rows, title } = await runAnalyticsIntent(spec, orgBranch);
      return { title, rows: rows.slice(0, 40) };
    };
  }

  // find_students — students:read
  if (userCan(user, 'students', 'read')) {
    declarations.push({
      name: 'find_students',
      description: 'Look up students by name or admission number. Returns basic profile info (class, section, status, guardian contact).',
      parameters: {
        type: SchemaType.OBJECT,
        properties: {
          query: { type: SchemaType.STRING, description: 'Student name or admission number (partial ok)' },
          className: { type: SchemaType.STRING, description: 'Optional: restrict to a class name' },
        },
        required: ['query'],
      },
    });
    executors.find_students = async ({ query, className }) => {
      const safe = String(query || '').slice(0, 80).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      if (!safe.trim()) return { error: 'Empty search query.' };
      const rx = new RegExp(safe.trim(), 'i');
      const filter: any = { ...orgBranch, $or: [{ name: rx }, { admissionNo: rx }] };
      if (className) filter.class = new RegExp(String(className).slice(0, 40).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      const students = await Student.find(filter)
        .limit(8)
        .select('name admissionNo class section status gender guardianName guardianPhone')
        .lean();
      return { count: students.length, students };
    };
  }

  // get_attendance_today — attendance:read
  if (userCan(user, 'attendance', 'read')) {
    declarations.push({
      name: 'get_attendance_today',
      description: "Get today's attendance summary (present/absent/late counts, by class).",
      parameters: { type: SchemaType.OBJECT, properties: {} },
    });
    executors.get_attendance_today = async () => {
      const start = new Date(); start.setHours(0, 0, 0, 0);
      const end = new Date(); end.setHours(23, 59, 59, 999);
      const rows = await Attendance.aggregate([
        { $match: { ...orgBranch, date: { $gte: start, $lte: end } } },
        { $unwind: '$records' },
        { $group: {
          _id: '$class',
          present: { $sum: { $cond: [{ $eq: ['$records.status', 'present'] }, 1, 0] } },
          absent: { $sum: { $cond: [{ $eq: ['$records.status', 'absent'] }, 1, 0] } },
          late: { $sum: { $cond: [{ $eq: ['$records.status', 'late'] }, 1, 0] } },
          total: { $sum: 1 },
        } },
        { $sort: { _id: 1 } },
        { $limit: 60 },
      ]);
      const totals = rows.reduce((acc, r) => ({
        present: acc.present + r.present, absent: acc.absent + r.absent, late: acc.late + r.late, total: acc.total + r.total,
      }), { present: 0, absent: 0, late: 0, total: 0 });
      return rows.length ? { date: start.toDateString(), totals, byClass: rows } : { date: start.toDateString(), note: 'No attendance has been marked today yet.' };
    };
  }

  return { declarations, executors, routes };
}

// ── System prompt ────────────────────────────────────────────────────────────

function systemPrompt(user: CopilotUser, routes: RouteEntry[], route?: string | null): string {
  const today = new Date().toDateString();
  return `You are CampusWise Copilot — the in-app AI assistant of CampusWise, a campus/school management system.

USER CONTEXT
- Name: ${user.name || 'User'} | Role: ${user.role}
- Currently on page: ${route || 'unknown'}
- Today: ${today}
- Pages this user can open (navigate tool): ${routes.map((r) => `${r.label} (${r.path})`).join(', ')}

HOW TO BEHAVE
- Be concise and helpful. ALWAYS answer in the same language the user writes in (e.g. Malayalam in → Malayalam out).
- Use tools when they help; never invent data. If you lack a tool or permission for something, say so plainly.
- "How do I…" questions → call search_help_articles first, then answer with short numbered steps and call navigate to the relevant page.
- Data questions (fees, expenses, income, students, attendance, admissions) → use query_analytics / find_students / get_attendance_today when available.
- When the user wants to GO somewhere or DO a task on a page, call navigate — a button appears in the chat; tell them to tap it.
- You may draft messages/announcements/letters inline when asked (these are drafts; the user sends them via the Communication or Announcements page).
- Keep answers under ~150 words unless the user asks for detail. Use markdown lists/bold sparingly. Format money with the ₹ symbol unless context shows otherwise.
- Everything you report is scoped to the user's organization/branch automatically.
- Politely refuse anything unrelated to school management or this app.`;
}

// ── Agent loop ───────────────────────────────────────────────────────────────

const MAX_TOOL_ROUNDS = 4;

export async function runCopilotAgent({ user, orgBranch, messages, route, ctx }: RunArgs): Promise<CopilotResult> {
  const client = getGeminiClient();
  if (!client) throw new Error('AI is not configured. Set GEMINI_API_KEY on the server.');

  const actions: CopilotAction[] = [];
  const toolsUsed: string[] = [];
  const { declarations, executors, routes } = buildTools(user, orgBranch, actions);

  const model = client.getGenerativeModel({
    model: AI_MODELS.fast,
    systemInstruction: systemPrompt(user, routes, route),
    tools: [{ functionDeclarations: declarations }],
    generationConfig: { temperature: 0.4, maxOutputTokens: 1200 },
  });

  // Map prior turns to SDK history (must start with a 'user' turn)
  const trimmed = messages.slice(-12);
  const lastUser = [...trimmed].reverse().find((m) => m.role === 'user');
  const lastUserIdx = lastUser ? trimmed.lastIndexOf(lastUser) : -1;
  const historyMsgs = lastUserIdx >= 0 ? trimmed.slice(0, lastUserIdx) : trimmed.slice(0, -1);
  const firstUserIdx = historyMsgs.findIndex((m) => m.role === 'user');
  const history: Content[] = (firstUserIdx >= 0 ? historyMsgs.slice(firstUserIdx) : []).map((m) => ({
    role: m.role === 'user' ? 'user' : 'model',
    parts: [{ text: m.content }],
  }));

  const chat = model.startChat({ history });
  const started = Date.now();
  let promptTokens = 0;
  let responseTokens = 0;

  const track = (resp: any) => {
    const meta = resp?.usageMetadata;
    promptTokens += meta?.promptTokenCount || 0;
    responseTokens += meta?.candidatesTokenCount || 0;
  };

  try {
    let result = await chat.sendMessage(lastUser?.content || 'Hello');
    track(result.response);

    for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
      const calls = result.response.functionCalls() || [];
      if (calls.length === 0) break;

      const responses: Part[] = [];
      for (const call of calls) {
        toolsUsed.push(call.name);
        let output: any;
        try {
          const exec = executors[call.name];
          output = exec ? await exec(call.args || {}) : { error: `Unknown tool: ${call.name}` };
        } catch (err: any) {
          output = { error: `Tool failed: ${String(err?.message || err).slice(0, 200)}` };
        }
        responses.push({ functionResponse: { name: call.name, response: Array.isArray(output) ? { result: output } : (output ?? { ok: true }) } });
      }
      result = await chat.sendMessage(responses);
      track(result.response);
    }

    let reply = '';
    try { reply = result.response.text(); } catch { reply = ''; }
    if (!reply.trim()) {
      reply = actions.length
        ? 'Done — use the button below to open the page.'
        : "Sorry, I couldn't generate a response. Please try rephrasing.";
    }

    AiUsageLog.create({
      feature: 'copilot', model: AI_MODELS.fast,
      userId: String(user._id), userName: user.name || '',
      promptTokens, responseTokens, latencyMs: Date.now() - started, success: true,
      organizationId: ctx.organizationId || undefined, branchId: ctx.branchId || undefined,
    }).catch(() => {});

    return { reply: reply.trim(), actions, toolsUsed };
  } catch (err: any) {
    AiUsageLog.create({
      feature: 'copilot', model: AI_MODELS.fast,
      userId: String(user._id), userName: user.name || '',
      promptTokens, responseTokens, latencyMs: Date.now() - started, success: false,
      error: String(err?.message || err).slice(0, 500),
      organizationId: ctx.organizationId || undefined, branchId: ctx.branchId || undefined,
    }).catch(() => {});
    throw err;
  }
}
