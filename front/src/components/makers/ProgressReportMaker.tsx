"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import * as XLSX from "xlsx";
import { X } from "lucide-react";
import StudentPicker from "@/components/admin/StudentPicker";
import SignatoryPicker from "@/components/admin/SignatoryPicker";
import type { StudentDTO, StaffDTO } from "@/lib/actions";
import { brandSlug } from "@/lib/makerBranding";
import { useMakerBranding } from "@/hooks/useBrandAssets";
import { useToast } from "@/hooks/use-toast";
import { useSubjects, useAcademicClasses } from "@/hooks/useAcademics";
import {
  resolveMakerTheme,
  makerThemeCssVars,
  type MakerThemeParams,
  type ResolvedMakerTheme,
} from "@/lib/makerTheme";
import { FileSpreadsheet, FileText, LayoutTemplate, Stamp } from "lucide-react";
import { MakerSection, makerInputCls } from "./shared/MakerShell";
import { useMakerExport } from "./shared/MakerCanvas";
import { EditorShell } from "./editor/EditorShell";
import { EditorCanvas } from "./editor/EditorCanvas";
import { useEditor } from "./editor/useEditor";
import { useMakerProject } from "./editor/useMakerProject";
import { makeThumbnail } from "./editor/thumbnail";
import type { EditableDef, ThemeColorKey } from "./editor/editorTypes";
import { DesignPicker } from "./shared/DesignPicker";
import { ThemeControls } from "./shared/ThemeControls";
import { BrandAssetPanel, type BrandOverrides } from "./shared/BrandAssetPanel";
import { exportZip, type BulkProgress } from "./shared/bulkExport";

/**
 * Progress Report card maker (admin only).
 *
 * Pick a grade (A+ … D) for each subject and the card shows the grade +
 * an automatic remark. Only the subjects that have a grade appear on the
 * card. Pick the exam (Monthly / First–Third Term / Annual), add the
 * student's details and an optional photo, choose a design, tune the theme
 * (colours, fonts, logo), then download a high-res PNG. A class-teacher /
 * principal signature is rendered in a handwriting font when no signature
 * image is supplied.
 *
 * Bulk mode: upload an Excel sheet (Name, Class, Roll + one grade column
 * per subject) and every row is rendered and delivered as a single ZIP
 * download.
 */

/* ------------------------------- Grades -------------------------------- */

type Grade = { grade: string; remark: string; tier: number };

// Grades are entered directly (no marks). Each grade carries a remark, a
// colour tier and a point used to average the overall grade.
const GRADE_LIST: { grade: string; remark: string; tier: number; point: number }[] = [
  { grade: "A+", remark: "Outstanding", tier: 5, point: 8 },
  { grade: "A", remark: "Excellent", tier: 5, point: 7 },
  { grade: "B+", remark: "Very Good", tier: 4, point: 6 },
  { grade: "B", remark: "Good", tier: 4, point: 5 },
  { grade: "C+", remark: "Above Average", tier: 3, point: 4 },
  { grade: "C", remark: "Average", tier: 3, point: 3 },
  { grade: "D+", remark: "Satisfactory", tier: 2, point: 2 },
  { grade: "D", remark: "Needs Improvement", tier: 2, point: 1 },
];

const GRADE_VALUES = GRADE_LIST.map((g) => g.grade);

function normalizeGrade(raw: string): string {
  const s = raw.trim().toUpperCase().replace(/\s+/g, "");
  return GRADE_VALUES.includes(s) ? s : "";
}

function gradeInfo(grade: string): Grade | null {
  const g = GRADE_LIST.find((x) => x.grade === grade);
  return g ? { grade: g.grade, remark: g.remark, tier: g.tier } : null;
}

/* ------------------------------- Exams --------------------------------- */

type ExamId = "monthly" | "term1" | "term2" | "term3" | "annual";

const EXAM_TYPES: { id: ExamId; label: string; ml: string }[] = [
  { id: "monthly", label: "Monthly Test", ml: "മന്ത്‌ലി ടെസ്റ്റ്" },
  { id: "term1", label: "First Term Examination", ml: "ഒന്നാം ടേം പരീക്ഷ" },
  { id: "term2", label: "Second Term Examination", ml: "രണ്ടാം ടേം പരീക്ഷ" },
  { id: "term3", label: "Third Term Examination", ml: "മൂന്നാം ടേം പരീക്ഷ" },
  { id: "annual", label: "Annual Examination", ml: "വാർഷിക പരീക്ഷ" },
];

/* ------------------------------ Designs -------------------------------- */

type DesignId = 1 | 2 | 3;

const DESIGNS: { id: DesignId; name: string; hint: string }[] = [
  { id: 1, name: "Classic Maroon", hint: "Maroon header, ruled table" },
  { id: 2, name: "Elegant Gold", hint: "Framed cream, gold accents" },
  { id: 3, name: "Modern Minimal", hint: "Clean white, left-aligned header" },
];

const REPORT_BG: Record<DesignId, string> = { 1: "#FFFFFF", 2: "#F4EEE3", 3: "#FFFFFF" };

// Used only when the organization has no subjects configured yet.
const DEFAULT_SUBJECTS = [
  "English",
  "Malayalam",
  "Hindi",
  "Mathematics",
  "Science",
  "Social Science",
  "General Knowledge",
  "Computer Science",
  "EBS",
  "Lisani",
  "Thilawath",
  "Hifd",
];

// Used only when the organization has no classes configured yet.
const CLASS_OPTIONS = [
  "LKG", "UKG", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12",
];

/* ------------------------------ Data types ----------------------------- */

type ReportBranding = {
  school: string;
  website: string;
  logo?: string;
  whiteLogo?: string;
};

type Subject = { name: string; grade: string };

type ReportData = {
  design: DesignId;
  exam: ExamId;
  year: string;
  studentName: string;
  klass: string;
  roll: string;
  photo: string | null;
  subjects: Subject[];
  teacher: string;
  teacherSig: string | null;
  principal: string;
  principalSig: string | null;
  date: string;
  branding: ReportBranding;
};

type GradedRow = { name: string; grade: string; remark: string; tier: number };

function gradedRows(subjects: Subject[]): GradedRow[] {
  const rows: GradedRow[] = [];
  for (const s of subjects) {
    const g = gradeInfo(normalizeGrade(s.grade));
    if (!s.name.trim() || !g) continue;
    rows.push({ name: s.name.trim(), grade: g.grade, remark: g.remark, tier: g.tier });
  }
  return rows;
}

function overallGrade(subjects: Subject[]): Grade | null {
  const points: number[] = [];
  for (const s of subjects) {
    if (!s.name.trim()) continue;
    const entry = GRADE_LIST.find((x) => x.grade === normalizeGrade(s.grade));
    if (entry) points.push(entry.point);
  }
  if (!points.length) return null;
  const avg = points.reduce((a, b) => a + b, 0) / points.length;
  const rounded = Math.round(avg);
  const best = GRADE_LIST.reduce(
    (b, x) => (Math.abs(x.point - rounded) < Math.abs(b.point - rounded) ? x : b),
    GRADE_LIST[0],
  );
  return { grade: best.grade, remark: best.remark, tier: best.tier };
}

/* ------------------------------ Card view ------------------------------ */

function ExamLabel({ exam }: { exam: ExamId }) {
  const e = EXAM_TYPES.find((x) => x.id === exam) ?? EXAM_TYPES[0];
  return <>{e.label}</>;
}

function ReportCard({ data }: { data: ReportData }) {
  const rows = gradedRows(data.subjects);
  const overall = overallGrade(data.subjects);
  const b = data.branding;
  const logo = data.design === 1 ? b.whiteLogo || b.logo : b.logo || b.whiteLogo;

  return (
    <div className={`zreport zr${data.design}`} data-edit="canvas">
      <div className="frame1" />
      <div className="frame2" />

      <div className="head">
        {logo && <img src={logo} alt={b.school} data-edit="logo" />}
        <div className="rtitle" data-edit="title">PROGRESS REPORT CARD</div>
        <div className="rsub" data-edit="subtitle">
          <ExamLabel exam={data.exam} />
          {data.year ? ` · ${data.year}` : ""}
        </div>
      </div>

      <div className="body">
        {/* Student strip */}
        <div className="student" data-edit="student">
          <div className="photo" data-edit="photo">
            {data.photo ? (
              <img src={data.photo} alt={data.studentName || "Student"} />
            ) : (
              <span className="ph">PHOTO</span>
            )}
          </div>
          <div className="sinfo">
            <div className="row">
              <span className="lbl">Name</span>
              <span className="val name">{data.studentName || "—"}</span>
            </div>
            <div className="grid2">
              <div className="row">
                <span className="lbl">Class</span>
                <span className="val">{data.klass || "—"}</span>
              </div>
              <div className="row">
                <span className="lbl">Roll No</span>
                <span className="val">{data.roll || "—"}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Marks table → grades only */}
        <table className="rtable" data-edit="table">
          <thead>
            <tr>
              <th className="cno">#</th>
              <th className="csub">Subject</th>
              <th className="cgr">Grade</th>
              <th className="crm">Remark</th>
            </tr>
          </thead>
          <tbody>
            {rows.length ? (
              rows.map((r, i) => (
                <tr key={i}>
                  <td className="cno">{i + 1}</td>
                  <td className="csub">{r.name}</td>
                  <td className="cgr">
                    <span className={`gbadge t${r.tier}`}>{r.grade}</span>
                  </td>
                  <td className="crm">{r.remark}</td>
                </tr>
              ))
            ) : (
              <tr>
                <td className="cno">1</td>
                <td className="csub ghost">Subject</td>
                <td className="cgr">
                  <span className="gbadge t5">A+</span>
                </td>
                <td className="crm ghost">Outstanding</td>
              </tr>
            )}
          </tbody>
        </table>

        {overall ? (
          <div className="overall" data-edit="overall">
            <span className="olbl">Overall Grade</span>
            <span className={`obadge t${overall.tier}`}>{overall.grade}</span>
            <span className="orem">{overall.remark}</span>
          </div>
        ) : null}

        {/* Signatures */}
        <div className="signs">
          <div className="sign" data-edit="sig1">
            <div className="sline">
              {data.teacherSig ? (
                <img src={data.teacherSig} alt="Signature" className="simg" />
              ) : data.teacher ? (
                <span className="hand">{data.teacher}</span>
              ) : null}
            </div>
            <div className="srule" />
            <div className="slabel">Class Teacher</div>
          </div>
          <div className="sign" data-edit="sig2">
            <div className="sline">
              {data.principalSig ? (
                <img src={data.principalSig} alt="Signature" className="simg" />
              ) : data.principal ? (
                <span className="hand">{data.principal}</span>
              ) : null}
            </div>
            <div className="srule" />
            <div className="slabel">Principal</div>
          </div>
        </div>
      </div>

      <div className="foot" data-edit="foot">
        <span>{data.date ? `Date: ${data.date}` : ""}</span>
        <span className="dom">{b.website}</span>
      </div>
    </div>
  );
}

/* --------------------------------- CSS --------------------------------- */

/**
 * Design stylesheet, parameterized by the resolved theme. The base rule set
 * already exposes local CSS custom properties (--maroon, --gold, --ink…), so
 * migrating to the shared theme is just feeding the resolved brand colours
 * into those properties instead of the old fixed Zenithia hex values.
 */
function progressCss(t: ResolvedMakerTheme): string {
  const BRAND = t.brand;
  const BRAND700 = t.brand700;
  const ACCENT = t.accent;
  const INK = t.ink;

  return `
.zreport, .zreport *{ margin:0; padding:0; box-sizing:border-box; }
.zreport{
  --maroon:${BRAND}; --maroon-deep:${BRAND700}; --maroon-glow:${BRAND700};
  --gold:${ACCENT}; --gold-deep:${ACCENT}; --gold-lite:${ACCENT};
  --ink:${INK}; --white:#F7F5F2; --cream:#F4EEE3;
  --t5:#1f7a4d; --t4:#2f6f9e; --t3:#b07d1e; --t2:#b5532a; --t1:#9a2330;
  width:800px; height:1120px; position:relative; overflow:hidden;
  font-family:var(--font-noto-sans-ml),'Noto Sans Malayalam',var(--mk-body-font, var(--font-inter)),'Inter',sans-serif;
  color:var(--ink);
}
.zreport img{ display:block; }
.zreport .hand{ font-family:var(--mk-script-font, var(--font-signature)),'Great Vibes',cursive; font-size:38px; line-height:1; color:var(--maroon); }

/* header */
.zreport .head{ display:flex; flex-direction:column; align-items:center; gap:8px; }
.zreport .rtitle{ font-family:var(--mk-heading-font, var(--font-cinzel)),'Cinzel',serif; letter-spacing:.18em; font-weight:800; }
.zreport .rsub{ font-size:16px; }

/* student strip */
.zreport .student{ display:flex; gap:20px; align-items:stretch; }
.zreport .photo{ width:112px; height:138px; flex:0 0 auto; display:flex; align-items:center; justify-content:center; overflow:hidden; }
.zreport .photo img{ width:100%; height:100%; object-fit:cover; }
.zreport .photo .ph{ font-size:13px; letter-spacing:.2em; color:var(--gold-deep); opacity:.7; }
.zreport .sinfo{ flex:1; display:flex; flex-direction:column; justify-content:center; gap:12px; }
.zreport .sinfo .grid2{ display:grid; grid-template-columns:1fr 1fr; gap:12px; }
.zreport .sinfo .row{ display:flex; flex-direction:column; gap:3px; }
.zreport .sinfo .lbl{ font-size:12px; letter-spacing:.08em; text-transform:uppercase; color:var(--gold-deep); font-weight:600; }
.zreport .sinfo .val{ font-size:20px; font-weight:600; }
.zreport .sinfo .val.name{ font-size:26px; font-weight:700; color:var(--maroon); }

/* table */
.zreport .rtable{ width:100%; border-collapse:collapse; }
.zreport .rtable th, .zreport .rtable td{ text-align:left; padding:13px 16px; font-size:19px; }
.zreport .rtable th{ font-size:14px; letter-spacing:.06em; text-transform:uppercase; }
.zreport .rtable .cno{ width:48px; text-align:center; }
.zreport .rtable .cgr{ width:120px; text-align:center; }
.zreport .rtable .crm{ width:230px; }
.zreport .rtable td.ghost{ opacity:.4; }
.zreport .gbadge{ display:inline-block; min-width:50px; padding:4px 12px; border-radius:999px; color:#fff; font-weight:800; font-size:18px; }
.zreport .gbadge.t5{ background:var(--t5); } .zreport .gbadge.t4{ background:var(--t4); }
.zreport .gbadge.t3{ background:var(--t3); } .zreport .gbadge.t2{ background:var(--t2); }
.zreport .gbadge.t1{ background:var(--t1); }

/* overall */
.zreport .overall{ display:flex; align-items:center; gap:16px; }
.zreport .overall .olbl{ font-size:18px; font-weight:700; color:var(--maroon); }
.zreport .obadge{ display:inline-block; min-width:56px; text-align:center; padding:6px 16px; border-radius:10px; color:#fff; font-weight:800; font-size:24px; }
.zreport .obadge.t5{ background:var(--t5); } .zreport .obadge.t4{ background:var(--t4); }
.zreport .obadge.t3{ background:var(--t3); } .zreport .obadge.t2{ background:var(--t2); }
.zreport .obadge.t1{ background:var(--t1); }
.zreport .overall .orem{ font-size:18px; font-weight:600; }

/* signatures */
.zreport .signs{ display:flex; gap:40px; margin-top:auto; }
.zreport .sign{ flex:1; text-align:center; }
.zreport .sign .sline{ height:52px; display:flex; align-items:flex-end; justify-content:center; }
.zreport .sign .simg{ max-height:50px; max-width:200px; object-fit:contain; }
.zreport .sign .srule{ border-top:1.5px solid var(--ink); margin-top:6px; }
.zreport .sign .slabel{ margin-top:8px; font-size:14px; font-weight:600; color:var(--ink); opacity:.8; }

/* footer */
.zreport .foot{ display:flex; align-items:center; justify-content:space-between; font-size:13px; }
.zreport .foot .dom{ font-family:var(--mk-body-font, var(--font-inter)),'Inter',sans-serif; letter-spacing:.06em; }

/* ===== Design 1 — Classic Maroon ===== */
.zr1{ background:var(--mk-bg, #ffffff); }
.zr1 .frame1, .zr1 .frame2{ display:none; }
.zr1 .head{ background:linear-gradient(135deg,var(--maroon),var(--maroon-deep));
  padding:34px 40px 26px; color:var(--gold-lite); position:relative; }
.zr1 .head img{ height:var(--mk-logo-size, 70px); }
.zr1 .head::after{ content:''; position:absolute; left:0; right:0; bottom:0; height:5px;
  background:linear-gradient(90deg,var(--gold-deep),var(--gold-lite),var(--gold-deep)); }
.zr1 .head .rtitle{ font-size:30px; color:#fff; }
.zr1 .head .rsub{ color:var(--gold-lite); }
.zr1 .body{ position:absolute; top:222px; left:0; right:0; bottom:0; padding:30px 44px 26px;
  display:flex; flex-direction:column; gap:24px; }
.zr1 .photo{ border:2px solid var(--maroon); border-radius:8px; background:var(--cream); }
.zr1 .rtable thead tr{ background:var(--maroon); color:#fff; }
.zr1 .rtable tbody tr:nth-child(even){ background:#faf6f1; }
.zr1 .rtable tbody td{ border-bottom:1px solid #ecdfe3; }
.zr1 .overall{ background:var(--cream); border-left:5px solid var(--maroon); border-radius:8px; padding:14px 20px; }
.zr1 .foot{ color:var(--ink); opacity:.65; padding-top:4px; }

/* ===== Design 2 — Elegant Gold ===== */
.zr2{ background:var(--mk-bg, #F4EEE3); }
.zr2 .frame1{ position:absolute; inset:22px; border:3px solid var(--maroon); }
.zr2 .frame2{ position:absolute; inset:30px; border:1px solid var(--gold-deep); }
.zr2 .head{ position:absolute; top:50px; left:60px; right:60px; gap:4px; }
.zr2 .head img{ height:var(--mk-logo-size, 84px); width:auto; margin-bottom:6px; }
.zr2 .head .rtitle{ font-size:27px; color:var(--maroon); margin-top:8px; padding-bottom:10px; }
.zr2 .head .rtitle{ position:relative; }
.zr2 .head .rtitle::after{ content:''; position:absolute; left:50%; bottom:0; transform:translateX(-50%);
  width:160px; height:2px; background:linear-gradient(90deg,transparent,var(--gold-deep),transparent); }
.zr2 .head .rsub{ color:var(--gold-deep); font-weight:600; margin-top:8px; }
.zr2 .body{ position:absolute; top:290px; left:60px; right:60px; bottom:54px;
  display:flex; flex-direction:column; gap:22px; }
.zr2 .photo{ border:2px solid var(--gold-deep); border-radius:8px; background:#fff; }
.zr2 .sinfo .val.name{ color:var(--maroon); }
.zr2 .rtable thead tr{ background:var(--gold-lite); color:var(--maroon); border-top:2px solid var(--gold-deep); border-bottom:2px solid var(--gold-deep); }
.zr2 .rtable tbody td{ border-bottom:1px solid #e3d4b8; }
.zr2 .overall{ border:1.5px solid var(--gold-deep); border-radius:8px; padding:14px 20px; background:#fff; }
.zr2 .foot{ color:var(--maroon); opacity:.8; }

/* ===== Design 3 — Modern Minimal ===== */
.zr3{ background:var(--mk-bg, #ffffff); }
.zr3 .frame1, .zr3 .frame2{ display:none; }
.zr3 .head{ align-items:flex-start; text-align:left; padding:36px 44px 20px; position:relative; gap:6px; }
.zr3 .head img{ height:var(--mk-logo-size, 56px); }
.zr3 .head::after{ content:''; position:absolute; left:44px; right:44px; bottom:0; height:3px; background:var(--maroon); }
.zr3 .head .rtitle{ font-size:26px; letter-spacing:.14em; color:var(--maroon); }
.zr3 .head .rsub{ color:var(--ink); opacity:.6; }
.zr3 .body{ position:absolute; top:190px; left:0; right:0; bottom:0; padding:26px 44px 26px;
  display:flex; flex-direction:column; gap:22px; }
.zr3 .photo{ border:1.5px solid var(--gold-deep); border-radius:6px; background:#fafafa; }
.zr3 .sinfo .val.name{ color:var(--maroon); }
.zr3 .rtable thead tr{ border-bottom:2px solid var(--maroon); }
.zr3 .rtable tbody tr:nth-child(even){ background:#fafafa; }
.zr3 .rtable tbody td{ border-bottom:1px solid #ececec; }
.zr3 .overall{ border-left:4px solid var(--maroon); background:#fafafa; border-radius:6px; padding:12px 18px; }
.zr3 .foot{ color:var(--ink); opacity:.55; }
`;
}

/* ------------------------------ Component ------------------------------ */

function slugify(s: string) {
  return (
    s
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 50) || "student"
  );
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(String(fr.result));
    fr.onerror = reject;
    fr.readAsDataURL(file);
  });
}

/** Let React paint the flushSync'ed state before capturing. */
const nextPaint = () =>
  new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));

type BulkStudent = { name: string; klass: string; roll: string; grades: Record<string, string> };

const W = 800;
const H = 1120;

export default function ProgressReportMaker() {
  const { toast } = useToast();
  const branding = useMakerBranding();
  const { data: apiSubjects } = useSubjects();
  const { data: apiClasses } = useAcademicClasses();

  const [design, setDesign] = useState<DesignId>(1);
  const [exam, setExam] = useState<ExamId>("term1");
  const [year, setYear] = useState("2025-26");

  const [studentName, setStudentName] = useState("");
  const [klass, setKlass] = useState("");
  const [roll, setRoll] = useState("");
  const [photo, setPhoto] = useState<string | null>(null);

  const [subjects, setSubjects] = useState<Subject[]>(
    DEFAULT_SUBJECTS.map((name) => ({ name, grade: "" })),
  );

  const [teacher, setTeacher] = useState("");
  const [teacherSig, setTeacherSig] = useState<string | null>(null);
  const [principal, setPrincipal] = useState("");
  const [principalSig, setPrincipalSig] = useState<string | null>(null);
  const [date, setDate] = useState("");

  const [themeParams, setThemeParams] = useState<MakerThemeParams>({});
  const [brandOverrides, setBrandOverrides] = useState<BrandOverrides>({});

  const [bulk, setBulk] = useState<BulkStudent[]>([]);
  const [bulkMsg, setBulkMsg] = useState<string | null>(null);
  const [progress, setProgress] = useState<BulkProgress | null>(null);

  const reportRef = useRef<HTMLDivElement>(null);

  // Adopt the org's own subjects (deduplicated) as the default subject rows,
  // the first time they load. Falls back to DEFAULT_SUBJECTS (already the
  // initial state) when the org has none configured. Guarded so a manual
  // edit or an Excel upload is never overwritten by a late-arriving fetch.
  const subjectsAppliedRef = useRef(false);
  useEffect(() => {
    if (subjectsAppliedRef.current || !apiSubjects) return;
    subjectsAppliedRef.current = true;
    const names = Array.from(new Set(apiSubjects.map((s) => s.name.trim()).filter(Boolean)));
    if (names.length) setSubjects(names.map((name) => ({ name, grade: "" })));
  }, [apiSubjects]);

  const classOptions = useMemo(() => {
    const names = (apiClasses ?? []).map((c) => c.name).filter(Boolean);
    return names.length ? names : CLASS_OPTIONS;
  }, [apiClasses]);

  const theme = useMemo(
    () => resolveMakerTheme(themeParams, branding.primaryColor),
    [themeParams, branding.primaryColor],
  );
  const bg = theme.bg ?? REPORT_BG[design];
  const css = useMemo(() => progressCss(theme), [theme]);
  const themeVars = useMemo(() => makerThemeCssVars(theme), [theme]);

  const cardBranding: ReportBranding = useMemo(
    () => ({
      school: branding.schoolName,
      website: branding.website,
      logo: brandOverrides.logo?.url ?? branding.logo.url,
      whiteLogo: brandOverrides.whiteLogo?.url ?? branding.whiteLogo.url,
    }),
    [branding, brandOverrides],
  );

  // Logo size flows through a CSS var so the design CSS stays static.
  const sizeVars = useMemo(() => {
    const v: Record<string, string> = {};
    const logoH = brandOverrides.logo?.height ?? branding.logo.height;
    if (logoH) v["--mk-logo-size"] = `${logoH}px`;
    return { ...themeVars, ...v };
  }, [themeVars, branding, brandOverrides]);

  const { capturePng, downloadPng, busy, setBusy } = useMakerExport(reportRef, { pixelRatio: 3 });

  const data: ReportData = useMemo(
    () => ({
      design,
      exam,
      year,
      studentName,
      klass,
      roll,
      photo,
      subjects,
      teacher,
      teacherSig,
      principal,
      principalSig,
      date,
      branding: cardBranding,
    }),
    [design, exam, year, studentName, klass, roll, photo, subjects, teacher, teacherSig, principal, principalSig, date, cardBranding],
  );

  /* subject helpers */
  const setSubjectName = (i: number, name: string) =>
    setSubjects((prev) => prev.map((s, k) => (k === i ? { ...s, name } : s)));
  const setSubjectGrade = (i: number, grade: string) =>
    setSubjects((prev) => prev.map((s, k) => (k === i ? { ...s, grade } : s)));
  const addSubject = () => setSubjects((prev) => [...prev, { name: "", grade: "" }]);
  const removeSubject = (i: number) => setSubjects((prev) => prev.filter((_, k) => k !== i));

  /* uploads */
  const onPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (f) setPhoto(await fileToDataUrl(f));
    e.target.value = "";
  };
  const onSignature = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (f) setTeacherSig(await fileToDataUrl(f));
    e.target.value = "";
  };
  const onPrincipalSig = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (f) setPrincipalSig(await fileToDataUrl(f));
    e.target.value = "";
  };

  const fillFromStudent = (s: StudentDTO) => {
    setStudentName(s.name);
    setKlass(s.klass ? `Class ${s.klass}` : "");
    setRoll(s.admissionNo);
    setPhoto(s.photoUrl);
  };

  const fillFromTeacher = useCallback((s: StaffDTO) => {
    setTeacher(s.name);
    setTeacherSig(s.signature);
  }, []);

  const fillFromPrincipal = useCallback((s: StaffDTO) => {
    setPrincipal(s.name);
    setPrincipalSig(s.signature);
  }, []);

  /* single download */
  const onDownload = useCallback(async () => {
    try {
      await downloadPng(`${brandSlug()}-report-${slugify(studentName)}.png`, bg);
    } catch (err) {
      console.error(err);
      toast({
        title: "Could not generate the report",
        description: "Please try again. If a logo was just changed, wait a moment for it to load.",
        variant: "destructive",
      });
    }
  }, [downloadPng, studentName, bg, toast]);

  /* ------------------------------- Bulk -------------------------------- */

  const subjectNames = useMemo(
    () => subjects.map((s) => s.name.trim()).filter(Boolean),
    [subjects],
  );

  const downloadTemplate = useCallback(() => {
    const headers = ["Name", "Class", "Roll No", ...subjectNames];
    const sample = ["Aaron Thomas", "5 A", "12", ...subjectNames.map(() => "A+")];
    const ws = XLSX.utils.aoa_to_sheet([headers, sample]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Students");
    XLSX.writeFile(wb, "report-template.xlsx");
  }, [subjectNames]);

  const downloadSample = useCallback(() => {
    const headers = ["Name", "Class", "Roll No", ...subjectNames];
    const cycle = GRADE_VALUES; // A+, A, B+, B, C+, C, D+, D
    const sampleStudents = [
      { name: "Aaron Thomas", klass: "5 A", roll: "12" },
      { name: "Fathima Rishana", klass: "5 A", roll: "13" },
      { name: "Mohammed Sinan", klass: "5 A", roll: "14" },
      { name: "Diya Krishna", klass: "5 A", roll: "15" },
    ];
    const rows = sampleStudents.map((s, si) => [
      s.name,
      s.klass,
      s.roll,
      // Vary the grades per student so the example looks realistic.
      ...subjectNames.map((_, k) => cycle[(si + k) % cycle.length]),
    ]);
    const ws = XLSX.utils.aoa_to_sheet([headers, ...rows]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Students");
    XLSX.writeFile(wb, "report-sample.xlsx");
  }, [subjectNames]);

  const onExcel = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    setBulkMsg(null);
    try {
      const buf = await f.arrayBuffer();
      const wb = XLSX.read(buf, { type: "array" });
      const ws = wb.Sheets[wb.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: "" });
      if (!rows.length) {
        setBulkMsg("The sheet has no data rows.");
        return;
      }
      const keys = Object.keys(rows[0]);
      const find = (re: RegExp) => keys.find((k) => re.test(k.trim().toLowerCase()));
      const nameKey = find(/^name|student/);
      const classKey = find(/^class|std|division|sec/);
      const rollKey = find(/^roll|no\.?$|number|adm/);
      const known = new Set([nameKey, classKey, rollKey].filter(Boolean) as string[]);
      const subjectKeys = keys.filter((k) => !known.has(k));

      const students: BulkStudent[] = rows
        .map((r) => {
          const grades: Record<string, string> = {};
          for (const sk of subjectKeys) grades[sk.trim()] = normalizeGrade(String(r[sk] ?? ""));
          return {
            name: nameKey ? String(r[nameKey] ?? "").trim() : "",
            klass: classKey ? String(r[classKey] ?? "").trim() : "",
            roll: rollKey ? String(r[rollKey] ?? "").trim() : "",
            grades,
          };
        })
        .filter((s) => s.name);

      if (!students.length) {
        setBulkMsg("Could not find a 'Name' column with student names.");
        return;
      }
      // Adopt the subject columns from the sheet so cards match the upload.
      setSubjects(subjectKeys.map((k) => ({ name: k.trim(), grade: "" })));
      setBulk(students);
      // Load the first student into the preview.
      loadStudent(students[0], subjectKeys.map((k) => k.trim()));
      setBulkMsg(`${students.length} students loaded. Click a name to preview, or download all.`);
    } catch (err) {
      console.error(err);
      setBulkMsg("Could not read that file. Please upload a valid .xlsx sheet.");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loadStudent = (s: BulkStudent, names?: string[]) => {
    setStudentName(s.name);
    setKlass(s.klass);
    setRoll(s.roll);
    const order = names ?? subjectNames;
    setSubjects(order.map((name) => ({ name, grade: s.grades[name] ?? "" })));
  };

  const downloadAll = useCallback(async () => {
    if (!bulk.length) return;
    setBusy(true);
    setProgress(null);
    const names = subjectNames;
    try {
      await exportZip({
        items: bulk,
        zipName: `${brandSlug()}-progress-reports.zip`,
        fileName: (s, i) => `${String(i + 1).padStart(2, "0")}-${slugify(s.name)}.png`,
        label: (s) => s.name,
        onProgress: setProgress,
        render: async (s) => {
          flushSync(() => {
            setStudentName(s.name);
            setKlass(s.klass);
            setRoll(s.roll);
            setSubjects(names.map((name) => ({ name, grade: s.grades[name] ?? "" })));
          });
          await nextPaint();
          return capturePng(bg);
        },
      });
      toast({ title: "Done", description: `${bulk.length} report cards downloaded as a ZIP.` });
    } catch (err) {
      console.error(err);
      toast({
        title: "Bulk export failed",
        description: "Something went wrong while generating. Please try again.",
        variant: "destructive",
      });
    } finally {
      setProgress(null);
      setBusy(false);
    }
  }, [bulk, subjectNames, capturePng, bg, setBusy, toast]);

  const inputCls = makerInputCls;

  /* --------------------- Canva-style canvas editing -------------------- */

  const elements = useMemo<EditableDef[]>(() => {
    const logoKey = design === 1 ? "whiteLogo" : "logo";
    return [
      { id: "canvas", label: "Report card", kind: "canvas", locked: true },
      {
        id: "logo",
        label: "Logo",
        kind: "image",
        image: { set: (url) => setBrandOverrides((p) => ({ ...p, [logoKey]: { ...(p[logoKey] ?? {}), url } })) },
      },
      { id: "title", label: "Title", kind: "text" },
      { id: "subtitle", label: "Exam & year", kind: "text" },
      { id: "student", label: "Student strip", kind: "block" },
      { id: "photo", label: "Photo", kind: "image", image: { set: (url) => setPhoto(url) } },
      { id: "table", label: "Grades table", kind: "block" },
      { id: "overall", label: "Overall grade", kind: "block" },
      { id: "sig1", label: "Teacher signature", kind: "block" },
      { id: "sig2", label: "Principal signature", kind: "block" },
      { id: "foot", label: "Footer", kind: "text" },
    ];
  }, [design]);

  const editor = useEditor(String(design), elements);

  const onThemeColor = useCallback(
    (key: ThemeColorKey, v: string) => setThemeParams((p) => ({ ...p, [key]: v })),
    [],
  );

  /* --------------------------- Save / projects ------------------------- */

  const project = useMakerProject("progress", {
    deriveName: () => (studentName.trim() ? `${studentName.trim()} — report` : "Untitled report"),
    getSnapshot: () => ({
      design, exam, year, studentName, klass, roll, photo, subjects,
      teacher, teacherSig, principal, principalSig, date,
      themeParams, brandOverrides, editor: editor.serialize(),
    }),
    applySnapshot: (s: any) => {
      setDesign(s.design ?? 1);
      setExam(s.exam ?? "term1");
      setYear(s.year ?? "2025-26");
      setStudentName(s.studentName ?? "");
      setKlass(s.klass ?? "");
      setRoll(s.roll ?? "");
      setPhoto(s.photo ?? null);
      if (Array.isArray(s.subjects)) setSubjects(s.subjects);
      setTeacher(s.teacher ?? "");
      setTeacherSig(s.teacherSig ?? null);
      setPrincipal(s.principal ?? "");
      setPrincipalSig(s.principalSig ?? null);
      setDate(s.date ?? "");
      setThemeParams(s.themeParams ?? {});
      setBrandOverrides(s.brandOverrides ?? {});
      editor.hydrate(s.editor ?? {});
    },
    captureThumbnail: async () => {
      try {
        return await makeThumbnail(await capturePng(bg));
      } catch {
        return undefined;
      }
    },
  });

  return (
    <EditorShell
      title="Progress Report"
      editor={editor}
      project={project}
      onDownload={onDownload}
      busy={busy}
      downloadLabel="Download PNG"
      panels={[
        {
          id: "design",
          label: "Design",
          icon: LayoutTemplate,
          content: (
        <>
          {/* Exam + design */}
          <MakerSection title="Exam & design">
            <div className="mt-4 grid grid-cols-2 gap-3">
              <label className="block">
                <span className="mb-1 block text-sm font-medium text-ink/70">Examination</span>
                <select value={exam} onChange={(e) => setExam(e.target.value as ExamId)} className={inputCls}>
                  {EXAM_TYPES.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="mb-1 block text-sm font-medium text-ink/70">Academic year</span>
                <input type="text" value={year} onChange={(e) => setYear(e.target.value)} placeholder="2025-26" className={inputCls} />
              </label>
            </div>

            <div className="mt-4">
              <span className="mb-2 block text-sm font-medium text-ink/70">Design</span>
              <DesignPicker options={DESIGNS} value={design} onChange={setDesign} />
            </div>
          </MakerSection>

          {/* Theme */}
          <ThemeControls
            maker="progress"
            baseTemplate={String(design)}
            value={themeParams}
            onChange={setThemeParams}
            orgBrand={branding.primaryColor}
          />
        </>
          ),
        },
        {
          id: "content",
          label: "Student",
          icon: FileText,
          content: (
        <>
          {/* Student */}
          <MakerSection title="Student">
            <div className="mt-4 space-y-4">
              <StudentPicker onPick={fillFromStudent} />
              <label className="block">
                <span className="mb-1 block text-sm font-medium text-ink/70">Student name</span>
                <input type="text" value={studentName} onChange={(e) => setStudentName(e.target.value)} placeholder="e.g. Aaron Thomas" className={inputCls} />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="mb-1 block text-sm font-medium text-ink/70">Class / Division</span>
                  <input
                    type="text"
                    list="zr-classes"
                    value={klass}
                    onChange={(e) => setKlass(e.target.value)}
                    placeholder="Select or type, e.g. 5 A"
                    className={inputCls}
                  />
                  <datalist id="zr-classes">
                    {classOptions.map((c) => (
                      <option key={c} value={c} />
                    ))}
                  </datalist>
                </label>
                <label className="block">
                  <span className="mb-1 block text-sm font-medium text-ink/70">Roll No</span>
                  <input type="text" value={roll} onChange={(e) => setRoll(e.target.value)} placeholder="e.g. 12" className={inputCls} />
                </label>
              </div>
              <div className="flex items-center gap-3">
                <label className="cursor-pointer rounded-full border border-brand/40 px-4 py-2 text-xs font-medium text-brand transition hover:bg-brand/5">
                  {photo ? "Change photo" : "Upload photo"}
                  <input type="file" accept="image/*" onChange={onPhoto} className="hidden" />
                </label>
                {photo ? (
                  <button type="button" onClick={() => setPhoto(null)} className="text-xs font-medium text-red-600 hover:underline">
                    Remove photo
                  </button>
                ) : (
                  <span className="text-xs text-ink/45">Optional student photo</span>
                )}
              </div>
            </div>
          </MakerSection>

          {/* Subjects */}
          <MakerSection title="Subjects & grades">
            <p className="mt-1 text-xs text-ink/45">
              Pick a <strong>grade</strong> for each subject — the remark fills in automatically. Subjects left blank are skipped.
            </p>

            <div className="mt-4 space-y-2">
              <div className="grid grid-cols-[1fr_170px_28px] gap-2 px-1 text-xs font-medium text-ink/50">
                <span>Subject</span>
                <span>Grade</span>
                <span />
              </div>
              {subjects.map((s, i) => (
                <div key={i} className="grid grid-cols-[1fr_170px_28px] items-center gap-2">
                  <input
                    type="text"
                    value={s.name}
                    onChange={(e) => setSubjectName(i, e.target.value)}
                    placeholder="Subject"
                    className="rounded-lg border border-black/15 px-3 py-1.5 text-sm outline-none focus:border-brand"
                  />
                  <select
                    value={normalizeGrade(s.grade)}
                    onChange={(e) => setSubjectGrade(i, e.target.value)}
                    className="rounded-lg border border-black/15 px-2 py-1.5 text-sm outline-none focus:border-brand"
                  >
                    <option value="">— Select grade —</option>
                    {GRADE_LIST.map((g) => (
                      <option key={g.grade} value={g.grade}>
                        {g.grade} · {g.remark}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => removeSubject(i)}
                    className="text-ink/30 transition hover:text-red-600"
                    aria-label="Remove subject"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
            <button
              type="button"
              onClick={addSubject}
              className="mt-3 rounded-full border border-brand/40 px-3 py-1.5 text-xs font-medium text-brand transition hover:bg-brand/5"
            >
              + Add subject
            </button>
          </MakerSection>

        </>
          ),
        },
        {
          id: "brand",
          label: "Brand",
          icon: Stamp,
          content: (
        <>
          {/* Logo */}
          <BrandAssetPanel overrides={brandOverrides} onOverridesChange={setBrandOverrides} kinds={["logo", "whiteLogo"]} />

          {/* Signatures */}
          <MakerSection title="Signatures" hint="Class teacher and principal signatures appear at the foot of the card.">
            <div className="mt-4 rounded-xl border border-black/10 p-4">
              <span className="block text-sm font-semibold text-ink">Class teacher</span>
              <div className="mt-2">
                <SignatoryPicker onPick={fillFromTeacher} />
              </div>
              <input
                type="text"
                value={teacher}
                onChange={(e) => setTeacher(e.target.value)}
                placeholder="Class teacher name"
                className={`${inputCls} mt-2`}
              />
              <span className="mt-1 block text-xs text-ink/45">
                Printed as a handwritten-style signature when no image is uploaded.
              </span>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <label className="cursor-pointer rounded-full border border-brand/40 px-3 py-1.5 text-xs font-medium text-brand transition hover:bg-brand/5">
                  {teacherSig ? "Change signature" : "Upload signature"}
                  <input type="file" accept="image/*" onChange={onSignature} className="hidden" />
                </label>
                {teacherSig && (
                  <button type="button" onClick={() => setTeacherSig(null)} className="text-xs font-medium text-red-600 hover:underline">
                    Remove
                  </button>
                )}
              </div>
              {teacherSig && <img src={teacherSig} alt="Teacher signature" className="mt-2 h-10 object-contain" />}
            </div>

            <div className="mt-4 rounded-xl border border-black/10 p-4">
              <span className="block text-sm font-semibold text-ink">Principal</span>
              <div className="mt-2">
                <SignatoryPicker onPick={fillFromPrincipal} />
              </div>
              <input
                type="text"
                value={principal}
                onChange={(e) => setPrincipal(e.target.value)}
                placeholder="Principal name"
                className={`${inputCls} mt-2`}
              />
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <label className="cursor-pointer rounded-full border border-brand/40 px-3 py-1.5 text-xs font-medium text-brand transition hover:bg-brand/5">
                  {principalSig ? "Change signature" : "Upload signature"}
                  <input type="file" accept="image/*" onChange={onPrincipalSig} className="hidden" />
                </label>
                {principalSig && (
                  <button type="button" onClick={() => setPrincipalSig(null)} className="text-xs font-medium text-red-600 hover:underline">
                    Remove
                  </button>
                )}
              </div>
              {principalSig && <img src={principalSig} alt="Principal signature" className="mt-2 h-10 object-contain" />}
            </div>

            <label className="mt-4 block">
              <span className="mb-1 block text-sm font-medium text-ink/70">Date <span className="text-ink/40">(optional)</span></span>
              <input type="text" value={date} onChange={(e) => setDate(e.target.value)} placeholder="e.g. 10 June 2026" className={inputCls} />
            </label>
          </MakerSection>

        </>
          ),
        },
        {
          id: "bulk",
          label: "Bulk",
          icon: FileSpreadsheet,
          content: (
        <>
          {/* Bulk Excel */}
          <MakerSection
            title="Bulk from Excel"
            hint="Upload a sheet with Name, Class, Roll No and one grade column per subject (A+, A, B+, B, C+, C, D+, D). All rows download together as one ZIP."
          >
            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={downloadTemplate}
                className="rounded-full border border-brand/40 px-3 py-1.5 text-xs font-medium text-brand transition hover:bg-brand/5"
              >
                Download Excel template
              </button>
              <button
                type="button"
                onClick={downloadSample}
                className="rounded-full border border-brand/40 px-3 py-1.5 text-xs font-medium text-brand transition hover:bg-brand/5"
              >
                Download sample (filled)
              </button>
              <label className="cursor-pointer rounded-full bg-brand px-3 py-1.5 text-xs font-medium text-white transition hover:bg-brand-700">
                Upload Excel (.xlsx)
                <input type="file" accept=".xlsx,.xls,.csv" onChange={onExcel} className="hidden" />
              </label>
            </div>
            {bulkMsg && <p className="mt-3 text-xs text-ink/60">{bulkMsg}</p>}
            {bulk.length > 0 && (
              <>
                <div className="mt-3 max-h-40 space-y-1 overflow-auto rounded-lg border border-black/10 p-2">
                  {bulk.map((s, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => loadStudent(s)}
                      className={`block w-full truncate rounded px-2 py-1 text-left text-xs transition hover:bg-brand/5 ${
                        s.name === studentName ? "bg-brand/10 font-semibold text-brand" : "text-ink/70"
                      }`}
                    >
                      {i + 1}. {s.name} {s.klass ? `· ${s.klass}` : ""}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={downloadAll}
                  disabled={busy}
                  className="mt-3 w-full rounded-full bg-brand px-5 py-3 text-sm font-semibold text-white transition hover:bg-brand-700 disabled:opacity-60"
                >
                  {busy ? "Generating…" : `Download all ${bulk.length} cards (ZIP)`}
                </button>
                {progress && (
                  <div className="mt-3">
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-black/10">
                      <div
                        className="h-full rounded-full bg-brand transition-all"
                        style={{ width: `${Math.round((progress.index / progress.total) * 100)}%` }}
                      />
                    </div>
                    <p className="mt-1 text-center text-xs text-ink/60">
                      {progress.index} of {progress.total} — {progress.label}
                    </p>
                  </div>
                )}
              </>
            )}
          </MakerSection>

        </>
          ),
        },
      ]}
    >
      <EditorCanvas
        ref={reportRef}
        width={W}
        height={H}
        css={css}
        themeVars={sizeVars}
        editor={editor}
        theme={theme}
        bgDefault={REPORT_BG[design]}
        onThemeColor={onThemeColor}
      >
        <ReportCard data={data} />
      </EditorCanvas>
    </EditorShell>
  );
}
