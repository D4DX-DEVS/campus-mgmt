"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import * as XLSX from "xlsx";
import StudentPicker from "@/components/admin/StudentPicker";
import SignatoryPicker from "@/components/admin/SignatoryPicker";
import type { StudentDTO, StaffDTO } from "@/lib/actions";
import { brandSlug } from "@/lib/makerBranding";
import { useMakerBranding } from "@/hooks/useBrandAssets";
import { useToast } from "@/hooks/use-toast";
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
 * Certificate maker / downloader (admin only).
 *
 * Generate award and participation certificates for Arts, Sports, Day
 * Celebrations, Quiz competitions and any other event. Pick the award
 * (First / Second / Third / Participation), fill the event details, add an
 * optional student photo, choose a design, tune the theme (colours, fonts,
 * logo & seal), then download a high-res PNG.
 *
 * Bulk mode: upload an Excel sheet (Name, Class, Award) and every row is
 * rendered and delivered as a single ZIP download.
 *
 * Nothing is stored — every certificate is generated on the fly. Saved
 * custom themes live org-wide via /api/maker-themes.
 */

/* ------------------------------- Awards -------------------------------- */

type AwardId = "first" | "second" | "third" | "participant";

const AWARDS: {
  id: AwardId;
  label: string;
  prize: string;
  badge: string;
  color: string;
  participation: boolean;
}[] = [
  { id: "first", label: "First Prize", prize: "First", badge: "1ST", color: "#D4AF37", participation: false },
  { id: "second", label: "Second Prize", prize: "Second", badge: "2ND", color: "#9AA0A6", participation: false },
  { id: "third", label: "Third Prize", prize: "Third", badge: "3RD", color: "#C77B30", participation: false },
  { id: "participant", label: "Participation", prize: "", badge: "★", color: "#6E1E3C", participation: true },
];

function awardInfo(id: AwardId) {
  return AWARDS.find((a) => a.id === id) ?? AWARDS[0];
}

function normalizeAward(raw: string): AwardId {
  const s = raw.trim().toLowerCase();
  if (/(^1\b)|first|1st/.test(s)) return "first";
  if (/(^2\b)|second|2nd/.test(s)) return "second";
  if (/(^3\b)|third|3rd/.test(s)) return "third";
  return "participant";
}

/* ------------------------------ Designs -------------------------------- */

type DesignId = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;

const DESIGNS: { id: DesignId; name: string; hint: string }[] = [
  { id: 1, name: "Royal Maroon", hint: "Classic brand & gold — all purpose" },
  { id: 2, name: "Elegant Gold", hint: "Ornate cream double frame — formal" },
  { id: 3, name: "Islamic Heritage", hint: "Girih pattern & arch — Arts" },
  { id: 4, name: "Sports Champion", hint: "Laurel & medal banner — Sports" },
  { id: 5, name: "Festive Celebration", hint: "Bunting & confetti — Day events" },
  { id: 6, name: "Modern Minimal", hint: "Clean side band — Quiz & academic" },
  { id: 7, name: "Art Deco", hint: "Geometric stepped frame — formal galas" },
  { id: 8, name: "Royal Ribbon", hint: "Banner title & rosette — prize days" },
  { id: 9, name: "Aurora Modern", hint: "Soft gradient wash — contemporary" },
];

const CERT_BG: Record<DesignId, string> = {
  1: "#FFFFFF",
  2: "#F4EEE3",
  3: "#F6F1E7",
  4: "#FFFFFF",
  5: "#FBF7EF",
  6: "#FFFFFF",
  7: "#FAF7F0",
  8: "#FFFFFF",
  9: "#FFFFFF",
};

const CATEGORY_SUGGESTIONS = [
  "Arts",
  "Sports",
  "Day Celebration",
  "Quiz Competition",
  "Cultural Programme",
  "Academic",
  "Literary",
  "Co-curricular",
];

/* ------------------------------ Data types ----------------------------- */

type CertBranding = {
  school: string;
  logo?: string;
  whiteLogo?: string;
  seal?: string;
};

type CertData = {
  design: DesignId;
  award: AwardId;
  title: string; // big "CERTIFICATE" heading (editable on canvas)
  presentLine: string; // "This certificate is proudly presented to"
  subtitle: string; // optional override for "OF ACHIEVEMENT" line
  event: string;
  category: string;
  place: string;
  date: string;
  studentName: string;
  klass: string;
  includePhoto: boolean;
  photo: string | null;
  citation: string; // optional custom citation override
  sig1Name: string;
  sig1Role: string;
  sig1Img: string | null;
  sig2Name: string;
  sig2Role: string;
  sig2Img: string | null;
  branding: CertBranding;
};

function subtitleFor(d: CertData): string {
  if (d.subtitle.trim()) return d.subtitle.trim().toUpperCase();
  return awardInfo(d.award).participation ? "OF PARTICIPATION" : "OF ACHIEVEMENT";
}

function citationFor(d: CertData): string {
  if (d.citation.trim()) return d.citation.trim();
  const a = awardInfo(d.award);
  const event = d.event.trim();
  const cat = d.category.trim();
  const place = d.place.trim();
  let s = a.participation
    ? "for actively participating"
    : `for securing the ${a.label}`;
  if (event) s += ` in ${event}`;
  if (cat) s += ` (${cat})`;
  if (place) s += `, held at ${place}`;
  return s + ".";
}

/* ------------------------------ Card view ------------------------------ */

// Decorative SVGs take their colours from the --mk-* theme variables (set on
// the canvas wrapper) so they follow the selected theme in the exported PNG.

// Curved laurel branch (Sports design).
function Laurel({ flip }: { flip?: boolean }) {
  const leaves = Array.from({ length: 7 });
  return (
    <svg
      className="laurel"
      viewBox="0 0 70 96"
      aria-hidden
      style={flip ? { transform: "scaleX(-1)" } : undefined}
    >
      <path d="M52,90 C24,74 18,44 30,8" fill="none" strokeWidth="2.4" strokeLinecap="round" style={{ stroke: "var(--mk-accent)" }} />
      {leaves.map((_, i) => {
        const t = i / (leaves.length - 1);
        const cx = 52 - t * 24 - Math.sin(t * 3) * 4;
        const cy = 90 - t * 80;
        const rot = -52 + t * 22;
        return (
          <g key={i}>
            <ellipse cx={cx - 7} cy={cy} rx="9" ry="4" transform={`rotate(${rot - 18} ${cx - 7} ${cy})`} style={{ fill: "var(--mk-accent)" }} />
            <ellipse cx={cx + 6} cy={cy} rx="9" ry="4" transform={`rotate(${rot + 18} ${cx + 6} ${cy})`} style={{ fill: "var(--mk-accent)", opacity: 0.8 }} />
          </g>
        );
      })}
    </svg>
  );
}

// Triangular bunting flags across the top (Festive design).
function Bunting() {
  const n = 13;
  const w = 1056 / n;
  return (
    <svg className="bunting" viewBox="0 0 1056 56" preserveAspectRatio="none" aria-hidden>
      <path d="M0,7 Q528,22 1056,7" fill="none" strokeWidth="2.5" style={{ stroke: "var(--mk-accent)" }} />
      {Array.from({ length: n }).map((_, i) => {
        const x = i * w;
        const dip = 7 + Math.sin((i / (n - 1)) * Math.PI) * 8;
        return (
          <polygon
            key={i}
            points={`${x + 5},${dip} ${x + w - 5},${dip} ${x + w / 2},${dip + 36}`}
            style={{ fill: i % 2 ? "var(--mk-accent)" : "var(--mk-brand)" }}
            opacity="0.92"
          />
        );
      })}
    </svg>
  );
}

// Pointed mihrab-style arch behind the title (Islamic Heritage design).
function Arch() {
  return (
    <svg className="arch" viewBox="0 0 360 230" aria-hidden>
      <path
        d="M40,228 L40,96 C40,44 120,30 180,12 C240,30 320,44 320,96 L320,228"
        fill="none"
        strokeWidth="2"
        style={{ stroke: "var(--mk-accent)" }}
      />
      <path
        d="M52,228 L52,98 C52,52 122,40 180,24 C238,40 308,52 308,98 L308,228"
        fill="none"
        strokeWidth="1"
        style={{ stroke: "var(--mk-brand)", opacity: 0.35 }}
      />
    </svg>
  );
}

// Eight-pointed star medallion (Islamic Heritage corners).
function StarMark() {
  return (
    <svg className="starmark" viewBox="0 0 44 44" aria-hidden>
      <g fill="none" strokeWidth="1.3">
        <rect x="9" y="9" width="26" height="26" style={{ stroke: "var(--mk-accent)" }} />
        <rect x="9" y="9" width="26" height="26" transform="rotate(45 22 22)" style={{ stroke: "var(--mk-accent)" }} />
        <circle cx="22" cy="22" r="4.5" style={{ stroke: "var(--mk-brand)" }} />
      </g>
    </svg>
  );
}

// Stepped corner fan (Art Deco design).
function DecoFan({ corner }: { corner: "tl" | "tr" | "bl" | "br" }) {
  const rot = { tl: 0, tr: 90, br: 180, bl: 270 }[corner];
  return (
    <svg className={`decofan ${corner}`} viewBox="0 0 90 90" aria-hidden style={{ transform: `rotate(${rot}deg)` }}>
      {[14, 26, 38, 50].map((r, i) => (
        <path
          key={r}
          d={`M2,${2 + r} A${r},${r} 0 0 1 ${2 + r},2`}
          fill="none"
          strokeWidth={i === 3 ? 1.2 : 2.2}
          style={{ stroke: i % 2 ? "var(--mk-brand)" : "var(--mk-accent)" }}
        />
      ))}
      <circle cx="8" cy="8" r="3.5" style={{ fill: "var(--mk-accent)" }} />
    </svg>
  );
}

// Rosette behind the medal (Royal Ribbon design).
function Rosette() {
  const petals = Array.from({ length: 12 });
  return (
    <svg className="rosette" viewBox="0 0 120 120" aria-hidden>
      {petals.map((_, i) => (
        <ellipse
          key={i}
          cx="60"
          cy="24"
          rx="11"
          ry="22"
          transform={`rotate(${i * 30} 60 60)`}
          style={{ fill: i % 2 ? "var(--mk-accent)" : "var(--mk-brand)", opacity: 0.9 }}
        />
      ))}
      <circle cx="60" cy="60" r="26" style={{ fill: "#ffffff" }} />
    </svg>
  );
}

function CertificateCard({ data }: { data: CertData }) {
  const a = awardInfo(data.award);
  const citation = citationFor(data);
  const subtitle = subtitleFor(data);
  const showPhoto = data.includePhoto && !!data.photo;
  const d = data.design;
  const b = data.branding;
  const logoSrc = d === 4 ? b.whiteLogo || b.logo : b.logo;

  const metaParts: string[] = [];
  if (data.klass.trim()) metaParts.push(`Class ${data.klass.trim()}`);
  if (data.date.trim()) metaParts.push(data.date.trim());

  return (
    <div className={`zcert zc${d}`} data-edit="canvas">
      <div className="bgpattern" />
      <div className="frameA" />
      <div className="frameB" />

      <span className="corner tl" />
      <span className="corner tr" />
      <span className="corner bl" />
      <span className="corner br" />

      {d === 3 && (
        <>
          <Arch />
          <span className="starmark-pos tl"><StarMark /></span>
          <span className="starmark-pos tr"><StarMark /></span>
          <span className="starmark-pos bl"><StarMark /></span>
          <span className="starmark-pos br"><StarMark /></span>
        </>
      )}
      {d === 4 && <div className="sportband" />}
      {d === 5 && <Bunting />}
      {d === 6 && (
        <div className="sideband">
          <span className="sbword">CERTIFICATE</span>
        </div>
      )}
      {d === 7 && (
        <>
          <span className="decofan-pos tl"><DecoFan corner="tl" /></span>
          <span className="decofan-pos tr"><DecoFan corner="tr" /></span>
          <span className="decofan-pos bl"><DecoFan corner="bl" /></span>
          <span className="decofan-pos br"><DecoFan corner="br" /></span>
        </>
      )}
      {d === 9 && (
        <>
          <div className="aurora a1" />
          <div className="aurora a2" />
        </>
      )}

      <div className="cbody">
        {logoSrc && <img className="clogo" src={logoSrc} alt={b.school} data-edit="logo" />}

        <div className="ctitle" data-edit="title">{data.title.trim() || "CERTIFICATE"}</div>
        <div className="csub" data-edit="subtitle">{subtitle}</div>

        <div className="cdivider" data-edit="medal">
          {d === 4 && <Laurel />}
          {d === 8 && <span className="rosette-pos"><Rosette /></span>}
          <span className="dline" />
          <span className="dmedal" style={{ background: a.color }}>
            {a.badge}
          </span>
          <span className="dline" />
          {d === 4 && <Laurel flip />}
        </div>

        <div className="cpresent" data-edit="present">
          {data.presentLine.trim() || "This certificate is proudly presented to"}
        </div>

        {showPhoto && (
          <img className="cphoto" src={data.photo as string} alt={data.studentName} data-edit="photo" />
        )}

        <div className="cname" data-edit="name">{data.studentName || "Student Name"}</div>
        <div className="cnameline" />

        <div className="cbodytext" data-edit="citation">{citation}</div>
        {metaParts.length > 0 && <div className="cmeta" data-edit="meta">{metaParts.join("  ·  ")}</div>}

        <div className="cfooter">
          <div className="sig" data-edit="sig1">
            {data.sig1Img && <img className="sigimg" src={data.sig1Img} alt="" />}
            <div className="sigline">
              <div className="signame">{data.sig1Name || " "}</div>
              <div className="sigrole">{data.sig1Role || " "}</div>
            </div>
          </div>

          {b.seal && (
            <div className="seal" data-edit="seal">
              <img src={b.seal} alt="" />
            </div>
          )}

          <div className="sig" data-edit="sig2">
            {data.sig2Img && <img className="sigimg" src={data.sig2Img} alt="" />}
            <div className="sigline">
              <div className="signame">{data.sig2Name || " "}</div>
              <div className="sigrole">{data.sig2Role || " "}</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------ Helpers -------------------------------- */

function slugify(s: string) {
  return (
    s
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "") || "certificate"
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

type BulkRow = { name: string; klass: string; award: AwardId };

/* ------------------------------ Component ------------------------------ */

const W = 1200;
const H = 850;

export default function CertificateMaker() {
  const { toast } = useToast();
  const branding = useMakerBranding();

  const [design, setDesign] = useState<DesignId>(1);
  const [award, setAward] = useState<AwardId>("first");
  const [titleText, setTitleText] = useState("");
  const [presentLine, setPresentLine] = useState("");
  const [subtitle, setSubtitle] = useState("");
  const [event, setEvent] = useState("");
  const [category, setCategory] = useState("");
  const [place, setPlace] = useState("");
  const [date, setDate] = useState("");

  const [studentName, setStudentName] = useState("");
  const [klass, setKlass] = useState("");
  const [includePhoto, setIncludePhoto] = useState(false);
  const [photo, setPhoto] = useState<string | null>(null);

  const [citation, setCitation] = useState("");

  const [sig1Name, setSig1Name] = useState("");
  const [sig1Role, setSig1Role] = useState("Coordinator");
  const [sig1Img, setSig1Img] = useState<string | null>(null);
  const [sig2Name, setSig2Name] = useState("");
  const [sig2Role, setSig2Role] = useState("Principal");
  const [sig2Img, setSig2Img] = useState<string | null>(null);

  const [themeParams, setThemeParams] = useState<MakerThemeParams>({});
  const [brandOverrides, setBrandOverrides] = useState<BrandOverrides>({});

  const [bulk, setBulk] = useState<BulkRow[]>([]);
  const [bulkMsg, setBulkMsg] = useState<string | null>(null);
  const [progress, setProgress] = useState<BulkProgress | null>(null);

  const certRef = useRef<HTMLDivElement>(null);

  const theme = useMemo(
    () => resolveMakerTheme(themeParams, branding.primaryColor),
    [themeParams, branding.primaryColor],
  );
  const bg = theme.bg ?? CERT_BG[design];
  const css = useMemo(() => certCss(theme), [theme]);
  const themeVars = useMemo(() => makerThemeCssVars(theme), [theme]);

  const cardBranding: CertBranding = useMemo(
    () => ({
      school: branding.schoolName,
      logo: brandOverrides.logo?.url ?? branding.logo.url,
      whiteLogo: brandOverrides.whiteLogo?.url ?? branding.whiteLogo.url,
      seal: brandOverrides.seal?.url ?? branding.seal.url,
    }),
    [branding, brandOverrides],
  );

  // Logo/seal sizes flow through CSS vars so the design CSS stays static.
  const sizeVars = useMemo(() => {
    const v: Record<string, string> = {};
    const logoH = brandOverrides.logo?.height ?? branding.logo.height;
    const sealH = brandOverrides.seal?.height ?? branding.seal.height;
    if (logoH) v["--mk-logo-size"] = `${logoH}px`;
    if (sealH) v["--mk-seal-size"] = `${sealH}px`;
    return { ...themeVars, ...v };
  }, [themeVars, branding, brandOverrides]);

  const { capturePng, downloadPng, busy, setBusy } = useMakerExport(certRef, { pixelRatio: 2.5 });

  const data: CertData = useMemo(
    () => ({
      design,
      award,
      title: titleText,
      presentLine,
      subtitle,
      event,
      category,
      place,
      date,
      studentName,
      klass,
      includePhoto,
      photo,
      citation,
      sig1Name,
      sig1Role,
      sig1Img,
      sig2Name,
      sig2Role,
      sig2Img,
      branding: cardBranding,
    }),
    [
      design, award, titleText, presentLine, subtitle, event, category, place,
      date, studentName, klass, includePhoto, photo, citation, sig1Name,
      sig1Role, sig1Img, sig2Name, sig2Role, sig2Img, cardBranding,
    ],
  );

  /* --------------------- Canva-style canvas editing -------------------- */

  const elements = useMemo<EditableDef[]>(
    () => [
      { id: "canvas", label: "Certificate", kind: "canvas", locked: true },
      {
        id: "logo",
        label: "Logo",
        kind: "image",
        image: {
          set: (url) => {
            const key = design === 4 ? "whiteLogo" : "logo";
            setBrandOverrides((p) => ({ ...p, [key]: { ...(p[key] ?? {}), url } }));
          },
        },
      },
      { id: "title", label: "Title", kind: "text", text: { value: titleText, set: setTitleText } },
      { id: "subtitle", label: "Heading", kind: "text", text: { value: subtitle, set: setSubtitle } },
      { id: "medal", label: "Award medal", kind: "block" },
      { id: "present", label: "Presentation line", kind: "text", text: { value: presentLine, set: setPresentLine } },
      {
        id: "photo",
        label: "Student photo",
        kind: "image",
        image: {
          set: (url) => {
            setIncludePhoto(true);
            setPhoto(url);
          },
        },
      },
      { id: "name", label: "Student name", kind: "text", text: { value: studentName, set: setStudentName } },
      { id: "citation", label: "Citation", kind: "text", text: { value: citation, set: setCitation, multiline: true } },
      { id: "meta", label: "Class & date", kind: "text" },
      { id: "sig1", label: "Left signature", kind: "block" },
      {
        id: "seal",
        label: "Seal",
        kind: "image",
        image: { set: (url) => setBrandOverrides((p) => ({ ...p, seal: { ...(p.seal ?? {}), url } })) },
      },
      { id: "sig2", label: "Right signature", kind: "block" },
    ],
    [design, titleText, subtitle, presentLine, studentName, citation],
  );

  const editor = useEditor(String(design), elements);

  const onThemeColor = useCallback(
    (key: ThemeColorKey, v: string) => setThemeParams((p) => ({ ...p, [key]: v })),
    [],
  );

  /* --------------------------- Save / projects ------------------------- */

  const project = useMakerProject("certificate", {
    deriveName: () => (studentName.trim() ? `${studentName.trim()} — certificate` : "Untitled certificate"),
    getSnapshot: () => ({
      design, award, titleText, presentLine, subtitle, event, category, place, date,
      studentName, klass, includePhoto, photo, citation,
      sig1Name, sig1Role, sig1Img, sig2Name, sig2Role, sig2Img,
      themeParams, brandOverrides, editor: editor.serialize(),
    }),
    applySnapshot: (s: any) => {
      setDesign(s.design ?? 1);
      setAward(s.award ?? "first");
      setTitleText(s.titleText ?? "");
      setPresentLine(s.presentLine ?? "");
      setSubtitle(s.subtitle ?? "");
      setEvent(s.event ?? "");
      setCategory(s.category ?? "");
      setPlace(s.place ?? "");
      setDate(s.date ?? "");
      setStudentName(s.studentName ?? "");
      setKlass(s.klass ?? "");
      setIncludePhoto(!!s.includePhoto);
      setPhoto(s.photo ?? null);
      setCitation(s.citation ?? "");
      setSig1Name(s.sig1Name ?? "");
      setSig1Role(s.sig1Role ?? "Coordinator");
      setSig1Img(s.sig1Img ?? null);
      setSig2Name(s.sig2Name ?? "");
      setSig2Role(s.sig2Role ?? "Principal");
      setSig2Img(s.sig2Img ?? null);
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

  const onPhoto = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (f) setPhoto(await fileToDataUrl(f));
  }, []);

  const onSig1 = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (f) setSig1Img(await fileToDataUrl(f));
  }, []);

  const onSig2 = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (f) setSig2Img(await fileToDataUrl(f));
  }, []);

  const fillFromStudent = useCallback((s: StudentDTO) => {
    setStudentName(s.name);
    setKlass(s.klass ? `Class ${s.klass}` : "");
  }, []);

  const fillFromSig1 = useCallback((s: StaffDTO) => {
    setSig1Name(s.name);
    setSig1Role(s.designation || "Coordinator");
    setSig1Img(s.signature);
  }, []);

  const fillFromSig2 = useCallback((s: StaffDTO) => {
    setSig2Name(s.name);
    setSig2Role(s.designation || "Principal");
    setSig2Img(s.signature);
  }, []);

  const onDownload = useCallback(async () => {
    try {
      await downloadPng(`${brandSlug()}-certificate-${slugify(studentName)}.png`, bg);
    } catch (err) {
      console.error(err);
      toast({
        title: "Could not generate the certificate",
        description: "Please try again. If a logo was just changed, wait a moment for it to load.",
        variant: "destructive",
      });
    }
  }, [downloadPng, studentName, bg, toast]);

  /* ------------------------------- Bulk ------------------------------- */
  const downloadTemplate = useCallback(() => {
    const headers = ["Name", "Class", "Award"];
    const sample = [
      ["Aaron Thomas", "5 A", "First"],
      ["Fathima Rishana", "5 A", "Second"],
      ["Mohammed Sinan", "5 A", "Third"],
      ["Diya Krishna", "5 A", "Participant"],
    ];
    const ws = XLSX.utils.aoa_to_sheet([headers, ...sample]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Certificates");
    XLSX.writeFile(wb, "certificates-sample.xlsx");
  }, []);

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
      const awardKey = find(/award|prize|position|rank|place/);

      const parsed: BulkRow[] = rows
        .map((r) => ({
          name: String(nameKey ? r[nameKey] : "").trim(),
          klass: String(classKey ? r[classKey] : "").trim(),
          award: normalizeAward(String(awardKey ? r[awardKey] : "")),
        }))
        .filter((r) => r.name);

      if (!parsed.length) {
        setBulkMsg("Could not find a Name column with data.");
        return;
      }
      setBulk(parsed);
      setBulkMsg(`Loaded ${parsed.length} recipient(s). Pick one to preview, or download all as a ZIP.`);
    } catch (err) {
      console.error(err);
      setBulkMsg("Sorry, that file could not be read. Use the template.");
    }
  }, []);

  const loadRow = useCallback((r: BulkRow) => {
    setStudentName(r.name);
    setKlass(r.klass);
    setAward(r.award);
    setIncludePhoto(false);
    setPhoto(null);
    setCitation("");
  }, []);

  const downloadAll = useCallback(async () => {
    if (!bulk.length) return;
    setBusy(true);
    setProgress(null);
    try {
      await exportZip({
        items: bulk,
        zipName: `${brandSlug()}-certificates.zip`,
        fileName: (r, i) => `${String(i + 1).padStart(2, "0")}-${slugify(r.name)}.png`,
        label: (r) => r.name,
        onProgress: setProgress,
        render: async (r) => {
          flushSync(() => {
            setStudentName(r.name);
            setKlass(r.klass);
            setAward(r.award);
            setIncludePhoto(false);
            setPhoto(null);
            setCitation("");
          });
          await nextPaint();
          return capturePng(bg);
        },
      });
      toast({ title: "Done", description: `${bulk.length} certificates downloaded as a ZIP.` });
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
  }, [bulk, capturePng, bg, setBusy, toast]);

  const inputCls = makerInputCls;

  return (
    <EditorShell
      title="Certificate Maker"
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
          {/* Award & design */}
          <MakerSection title="Award & design">
            <div className="mt-4">
              <span className="mb-2 block text-sm font-medium text-ink/70">Award</span>
              <div className="grid grid-cols-2 gap-2">
                {AWARDS.map((a) => {
                  const active = a.id === award;
                  return (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => setAward(a.id)}
                      className={`flex min-w-0 items-center gap-2 rounded-xl border px-2.5 py-2 text-left text-[13px] transition-all ${
                        active ? "border-brand bg-brand/[0.05] ring-1 ring-brand/25" : "border-black/10 bg-white hover:border-brand/30 hover:shadow-sm"
                      }`}
                    >
                      <span
                        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[10px] font-bold text-white"
                        style={{ background: a.color }}
                      >
                        {a.badge}
                      </span>
                      <span className="min-w-0 truncate font-semibold text-ink">{a.participation ? "Participation" : a.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <label className="mt-4 block">
              <span className="mb-1 block text-sm font-medium text-ink/70">
                Heading <span className="text-ink/40">(optional)</span>
              </span>
              <input
                type="text"
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
                placeholder={awardInfo(award).participation ? "of Participation" : "of Achievement"}
                className={inputCls}
              />
            </label>

            <div className="mt-4">
              <span className="mb-2 block text-sm font-medium text-ink/70">Design</span>
              <DesignPicker options={DESIGNS} value={design} onChange={(id) => setDesign(id as DesignId)} />
            </div>
          </MakerSection>

          {/* Theme */}
          <ThemeControls
            maker="certificate"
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
          label: "Content",
          icon: FileText,
          content: (
        <>
          {/* Event */}
          <MakerSection title="Event">
            <label className="mt-4 block">
              <span className="mb-1 block text-sm font-medium text-ink/70">Event / competition name</span>
              <input
                type="text"
                value={event}
                onChange={(e) => setEvent(e.target.value)}
                placeholder="e.g. Annual Arts Fest 2026"
                className={inputCls}
              />
            </label>
            <div className="mt-4 grid grid-cols-2 gap-3">
              <label className="block">
                <span className="mb-1 block text-sm font-medium text-ink/70">Category</span>
                <input
                  type="text"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  placeholder="Arts / Sports …"
                  list="zc-categories"
                  className={inputCls}
                />
                <datalist id="zc-categories">
                  {CATEGORY_SUGGESTIONS.map((c) => (
                    <option key={c} value={c} />
                  ))}
                </datalist>
              </label>
              <label className="block">
                <span className="mb-1 block text-sm font-medium text-ink/70">
                  Venue <span className="text-ink/40">(optional)</span>
                </span>
                <input
                  type="text"
                  value={place}
                  onChange={(e) => setPlace(e.target.value)}
                  placeholder="e.g. School Auditorium"
                  className={inputCls}
                />
              </label>
            </div>
            <label className="mt-4 block">
              <span className="mb-1 block text-sm font-medium text-ink/70">
                Date <span className="text-ink/40">(optional)</span>
              </span>
              <input
                type="text"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                placeholder="e.g. 10 January 2026"
                className={inputCls}
              />
            </label>
            <label className="mt-4 block">
              <span className="mb-1 block text-sm font-medium text-ink/70">
                Custom citation <span className="text-ink/40">(optional — overrides the auto text)</span>
              </span>
              <textarea
                value={citation}
                onChange={(e) => setCitation(e.target.value)}
                rows={2}
                placeholder="Leave blank to auto-write from the award & event."
                className={inputCls}
              />
            </label>
          </MakerSection>

          {/* Recipient */}
          <MakerSection title="Recipient">
            <div className="mt-4">
              <StudentPicker onPick={fillFromStudent} />
            </div>
            <div className="mt-4 grid grid-cols-[1fr_auto] gap-3">
              <label className="block">
                <span className="mb-1 block text-sm font-medium text-ink/70">Student name</span>
                <input
                  type="text"
                  value={studentName}
                  onChange={(e) => setStudentName(e.target.value)}
                  placeholder="Full name"
                  className={inputCls}
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-sm font-medium text-ink/70">
                  Class <span className="text-ink/40">(opt.)</span>
                </span>
                <input
                  type="text"
                  value={klass}
                  onChange={(e) => setKlass(e.target.value)}
                  placeholder="5 A"
                  className={`${inputCls} w-24`}
                />
              </label>
            </div>

            <label className="mt-4 flex items-center gap-2 text-sm font-medium text-ink/70">
              <input
                type="checkbox"
                checked={includePhoto}
                onChange={(e) => setIncludePhoto(e.target.checked)}
                className="h-4 w-4 accent-brand"
              />
              Include student photo
            </label>

            {includePhoto && (
              <div className="mt-3 flex items-center gap-3">
                <label className="cursor-pointer rounded-full bg-brand px-3 py-1.5 text-xs font-medium text-white transition hover:bg-brand-700">
                  {photo ? "Change photo" : "Upload photo"}
                  <input type="file" accept="image/*" onChange={onPhoto} className="hidden" />
                </label>
                {photo && (
                  <>
                    <img src={photo} alt="" className="h-12 w-12 rounded-full object-cover ring-1 ring-black/10" />
                    <button type="button" onClick={() => setPhoto(null)} className="text-xs font-medium text-red-600 hover:underline">
                      Remove
                    </button>
                  </>
                )}
              </div>
            )}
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
          {/* Logo & seal */}
          <BrandAssetPanel overrides={brandOverrides} onOverridesChange={setBrandOverrides} />

          {/* Signatures */}
          <MakerSection title="Signatures" hint="Two signatories appear at the foot of the certificate.">
            {([
              { n: sig1Name, sn: setSig1Name, r: sig1Role, sr: setSig1Role, img: sig1Img, simg: setSig1Img, on: onSig1, pick: fillFromSig1, label: "Left signatory" },
              { n: sig2Name, sn: setSig2Name, r: sig2Role, sr: setSig2Role, img: sig2Img, simg: setSig2Img, on: onSig2, pick: fillFromSig2, label: "Right signatory" },
            ] as const).map((s, i) => (
              <div key={i} className="mt-4 rounded-xl border border-black/10 p-3">
                <span className="block text-xs font-semibold uppercase tracking-wide text-ink/45">{s.label}</span>
                <div className="mt-2">
                  <SignatoryPicker onPick={s.pick} />
                </div>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <input type="text" value={s.n} onChange={(e) => s.sn(e.target.value)} placeholder="Name" className={inputCls} />
                  <input type="text" value={s.r} onChange={(e) => s.sr(e.target.value)} placeholder="Designation" className={inputCls} />
                </div>
                <div className="mt-2 flex items-center gap-3">
                  <label className="cursor-pointer rounded-full border border-brand/40 px-3 py-1.5 text-xs font-medium text-brand transition hover:bg-brand/5">
                    {s.img ? "Change signature" : "Upload signature"}
                    <input type="file" accept="image/*" onChange={s.on} className="hidden" />
                  </label>
                  {s.img && (
                    <>
                      <img src={s.img} alt="" className="h-8 object-contain" />
                      <button type="button" onClick={() => s.simg(null)} className="text-xs font-medium text-red-600 hover:underline">
                        Remove
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))}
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
          {/* Bulk */}
          <MakerSection
            title="Bulk from Excel"
            hint="Upload a sheet with Name, Class, Award (First / Second / Third / Participant). All rows download together as one ZIP."
          >
            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={downloadTemplate}
                className="rounded-full border border-brand/40 px-3 py-1.5 text-xs font-medium text-brand transition hover:bg-brand/5"
              >
                Download sample Excel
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
                  {bulk.map((r, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => loadRow(r)}
                      className={`block w-full truncate rounded px-2 py-1 text-left text-xs transition hover:bg-brand/5 ${
                        r.name === studentName ? "bg-brand/10 font-semibold text-brand" : "text-ink/70"
                      }`}
                    >
                      {i + 1}. {r.name} {r.klass ? `· ${r.klass}` : ""} — {awardInfo(r.award).participation ? "Participant" : awardInfo(r.award).label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={downloadAll}
                  disabled={busy}
                  className="mt-3 w-full rounded-full bg-brand px-5 py-3 text-sm font-semibold text-white transition hover:bg-brand-700 disabled:opacity-60"
                >
                  {busy ? "Generating…" : `Download all ${bulk.length} certificates (ZIP)`}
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
        ref={certRef}
        width={W}
        height={H}
        css={css}
        themeVars={sizeVars}
        editor={editor}
        theme={theme}
        bgDefault={CERT_BG[design]}
        onThemeColor={onThemeColor}
      >
        <CertificateCard data={data} />
      </EditorCanvas>
    </EditorShell>
  );
}

/* -------------------------------- Styles ------------------------------- */

/**
 * Design stylesheet, parameterized by the resolved theme. Colours are
 * interpolated directly (rather than via CSS vars) because several designs
 * bake colours into data-URI background patterns, which cannot reference
 * variables. The stylesheet is memoized per theme.
 */
function certCss(t: ResolvedMakerTheme): string {
  const BRAND = t.brand;
  const BRAND700 = t.brand700;
  const ACCENT = t.accent;
  const INK = t.ink;
  const accentEnc = encodeURIComponent(ACCENT);
  const brandEnc = encodeURIComponent(BRAND);

  return `
.zcert {
  position: relative;
  width: 1200px;
  height: 850px;
  box-sizing: border-box;
  font-family: var(--mk-body-font, var(--font-inter)), system-ui, sans-serif;
  color: ${INK};
  overflow: hidden;
}
.zcert * { box-sizing: border-box; }

/* ---- Design 1: Royal Maroon ---- */
.zc1 { background: var(--mk-bg, #ffffff); }
.zc1 .frameA { position: absolute; inset: 26px; border: 3px solid ${BRAND}; border-radius: 4px; }
.zc1 .frameB { position: absolute; inset: 37px; border: 1px solid ${ACCENT}; border-radius: 2px; }

/* ---- Design 2: Elegant Gold ---- */
.zc2 { background: var(--mk-bg, #F4EEE3); }
.zc2 .frameA { position: absolute; inset: 26px; border: 2px solid ${ACCENT}; border-radius: 4px; }
.zc2 .frameB { position: absolute; inset: 35px; border: 4px double ${BRAND}; border-radius: 2px; }

/* ---- Design 3: Islamic Heritage (Arts) ---- */
.zc3 { background: var(--mk-bg, #F6F1E7); }
.zc3 .frameA { position: absolute; inset: 24px; border: 12px solid ${BRAND}; border-radius: 4px; }
.zc3 .frameB { position: absolute; inset: 40px; border: 1.5px solid ${ACCENT}; border-radius: 2px; box-shadow: inset 0 0 0 6px rgba(198,168,117,0.18); }
.zc3 .bgpattern {
  position: absolute; inset: 48px; z-index: 1; opacity: 0.13;
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='56' height='56' viewBox='0 0 56 56'%3E%3Cg fill='none' stroke='${brandEnc}' stroke-width='1.4'%3E%3Crect x='15' y='15' width='26' height='26'/%3E%3Crect x='15' y='15' width='26' height='26' transform='rotate(45 28 28)'/%3E%3Ccircle cx='28' cy='28' r='4'/%3E%3C/g%3E%3C/svg%3E");
  background-repeat: repeat;
}
.zc3 .arch { position: absolute; top: 96px; left: 50%; transform: translateX(-50%); width: 440px; height: 290px; z-index: 1; }
.zc3 .starmark-pos { position: absolute; width: 42px; height: 42px; z-index: 4; }
.zc3 .starmark-pos.tl { top: 60px; left: 60px; }
.zc3 .starmark-pos.tr { top: 60px; right: 60px; }
.zc3 .starmark-pos.bl { bottom: 60px; left: 60px; }
.zc3 .starmark-pos.br { bottom: 60px; right: 60px; }
.zc3 .corner { display: none; }

/* ---- Design 4: Sports Champion ---- */
.zc4 { background: var(--mk-bg, #ffffff); }
.zc4 .frameA { position: absolute; inset: 24px; border: 2.5px solid ${BRAND}; border-radius: 6px; }
.zc4 .frameB { position: absolute; inset: 33px; border: 1px solid ${ACCENT}; border-radius: 4px; }
.zc4 .sportband {
  position: absolute; top: 33px; left: 33px; right: 33px; height: 150px; z-index: 1;
  background:
    radial-gradient(120% 150% at 50% -40%, rgba(198,168,117,0.35) 0%, rgba(198,168,117,0) 60%),
    linear-gradient(180deg, ${BRAND} 0%, ${BRAND700} 100%);
  border-radius: 4px 4px 60% 60% / 4px 4px 38px 38px;
}
.zc4 .corner.tl, .zc4 .corner.tr { display: none; }

/* ---- Design 5: Festive Celebration (Day events) ---- */
.zc5 { background: var(--mk-bg, #FBF7EF); }
.zc5 .frameA { position: absolute; inset: 26px; border: 2px solid ${ACCENT}; border-radius: 10px; }
.zc5 .frameB { position: absolute; inset: 35px; border: 1px dashed ${BRAND}80; border-radius: 8px; }
.zc5 .bunting { position: absolute; top: 40px; left: 40px; right: 40px; height: 54px; z-index: 4; }
.zc5 .bgpattern {
  position: absolute; inset: 36px; z-index: 1; opacity: 0.5;
  background-image:
    radial-gradient(circle, ${ACCENT} 2px, transparent 2.5px),
    radial-gradient(circle, ${BRAND}80 2px, transparent 2.5px);
  background-size: 46px 46px, 46px 46px;
  background-position: 0 0, 23px 23px;
  -webkit-mask-image: radial-gradient(circle at 50% 46%, transparent 58%, #000 80%);
  mask-image: radial-gradient(circle at 50% 46%, transparent 58%, #000 80%);
}
.zc5 .corner { width: 40px; height: 40px; }

/* ---- Design 6: Modern Minimal (Quiz / academic) ---- */
.zc6 { background: var(--mk-bg, #ffffff); }
.zc6 .frameA { position: absolute; top: 28px; right: 28px; bottom: 28px; left: 150px; border: 1.5px solid ${BRAND}2e; border-radius: 4px; }
.zc6 .frameB { display: none; }
.zc6 .sideband {
  position: absolute; top: 0; bottom: 0; left: 0; width: 118px; z-index: 2;
  background: linear-gradient(180deg, ${BRAND} 0%, ${BRAND700} 100%);
  display: flex; align-items: center; justify-content: center;
  box-shadow: inset -6px 0 0 ${ACCENT};
}
.zc6 .sbword {
  writing-mode: vertical-rl; transform: rotate(180deg);
  font-family: var(--mk-heading-font, var(--font-cinzel)), serif; font-weight: 700;
  letter-spacing: 14px; font-size: 30px; color: rgba(255,255,255,0.92);
  text-indent: 14px;
}
.zc6 .corner { display: none; }

/* ---- Design 7: Art Deco ---- */
.zc7 { background: var(--mk-bg, #FAF7F0); }
.zc7 .frameA { position: absolute; inset: 26px; border: 2px solid ${BRAND}; border-radius: 2px; }
.zc7 .frameB { position: absolute; inset: 36px; border: 1px solid ${ACCENT}; border-radius: 2px; box-shadow: inset 0 0 0 5px transparent, 0 0 0 4px ${ACCENT}26; }
.zc7 .bgpattern {
  display: block;
  position: absolute; left: 40px; right: 40px; height: 14px; z-index: 2;
  top: auto; bottom: 52px;
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='28' height='14' viewBox='0 0 28 14'%3E%3Cpath d='M0,14 L14,0 L28,14' fill='none' stroke='${accentEnc}' stroke-width='1.6'/%3E%3C/svg%3E");
  background-repeat: repeat-x;
  opacity: 0.65;
}
.zc7 .decofan-pos { position: absolute; width: 88px; height: 88px; z-index: 4; }
.zc7 .decofan-pos.tl { top: 40px; left: 40px; }
.zc7 .decofan-pos.tr { top: 40px; right: 40px; }
.zc7 .decofan-pos.bl { bottom: 40px; left: 40px; }
.zc7 .decofan-pos.br { bottom: 40px; right: 40px; }
.zc7 .decofan { width: 100%; height: 100%; }
.zc7 .corner { display: none; }
.zc7 .ctitle { letter-spacing: 16px; }

/* ---- Design 8: Royal Ribbon ---- */
.zc8 { background: var(--mk-bg, #ffffff); }
.zc8 .frameA { position: absolute; inset: 26px; border: 3px solid ${BRAND}; border-radius: 4px; }
.zc8 .frameB { position: absolute; inset: 37px; border: 1px solid ${ACCENT}; border-radius: 2px; }
.zc8 .ctitle {
  background: linear-gradient(180deg, ${BRAND} 0%, ${BRAND700} 100%);
  color: #ffffff;
  padding: 14px 64px 12px;
  clip-path: polygon(0 0, 100% 0, calc(100% - 26px) 50%, 100% 100%, 0 100%, 26px 50%);
  font-size: 44px;
  letter-spacing: 12px;
}
.zc8 .csub { margin-top: 12px; }
.zc8 .rosette-pos { width: 108px; height: 108px; position: relative; display: inline-flex; align-items: center; justify-content: center; }
.zc8 .rosette { position: absolute; inset: 0; }
.zc8 .rosette-pos + .dline { display: none; }
.zc8 .cdivider { position: relative; }
.zc8 .cdivider .dmedal { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); }
.zc8 .cdivider .dline { display: none; }
.zc8 .corner { width: 38px; height: 38px; }

/* ---- Design 9: Aurora Modern ---- */
.zc9 { background: var(--mk-bg, #ffffff); }
.zc9 .frameA { position: absolute; inset: 30px; border: 1.5px solid ${INK}22; border-radius: 14px; }
.zc9 .frameB { display: none; }
.zc9 .aurora { position: absolute; z-index: 1; border-radius: 50%; filter: blur(2px); }
.zc9 .aurora.a1 {
  width: 560px; height: 560px; top: -240px; right: -170px;
  background: radial-gradient(circle at 35% 35%, ${ACCENT}40 0%, ${ACCENT}00 70%);
}
.zc9 .aurora.a2 {
  width: 640px; height: 640px; bottom: -300px; left: -200px;
  background: radial-gradient(circle at 60% 40%, ${BRAND}33 0%, ${BRAND}00 70%);
}
.zc9 .corner { display: none; }
.zc9 .ctitle { letter-spacing: 14px; }
.zc9 .cname { color: ${BRAND}; }

/* Decorative layers (shared) */
.bgpattern { display: none; }
.zc3 .bgpattern, .zc5 .bgpattern, .zc7 .bgpattern { display: block; }
.laurel { height: 92px; width: auto; }
.zcert .arch, .zcert .bunting, .zcert .starmark, .zcert .sportband, .zcert .sideband, .zcert .aurora, .zcert .decofan { pointer-events: none; }

.corner {
  position: absolute;
  width: 44px;
  height: 44px;
  z-index: 2;
}
.corner.tl { top: 48px; left: 48px; border-top: 3px solid ${ACCENT}; border-left: 3px solid ${ACCENT}; }
.corner.tr { top: 48px; right: 48px; border-top: 3px solid ${ACCENT}; border-right: 3px solid ${ACCENT}; }
.corner.bl { bottom: 48px; left: 48px; border-bottom: 3px solid ${ACCENT}; border-left: 3px solid ${ACCENT}; }
.corner.br { bottom: 48px; right: 48px; border-bottom: 3px solid ${ACCENT}; border-right: 3px solid ${ACCENT}; }

.cbody {
  position: absolute;
  inset: 72px;
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  z-index: 3;
}
.clogo { height: var(--mk-logo-size, 72px); width: auto; margin-bottom: 4px; }

.ctitle {
  font-family: var(--mk-heading-font, var(--font-cinzel)), serif;
  font-size: 52px;
  font-weight: 800;
  letter-spacing: 10px;
  line-height: 1;
  color: ${BRAND};
  text-indent: 10px;
}
.csub {
  font-family: var(--mk-heading-font, var(--font-cinzel)), serif;
  font-size: 19px;
  font-weight: 600;
  letter-spacing: 6px;
  color: ${ACCENT};
  filter: brightness(0.86);
  margin-top: 6px;
  text-indent: 6px;
}

.cdivider { display: flex; align-items: center; gap: 14px; margin: 16px 0 8px; }
.dline {
  width: 96px; height: 2px;
  background: linear-gradient(90deg, ${ACCENT}00 0%, ${ACCENT} 100%);
}
.cdivider .dline:last-child {
  background: linear-gradient(90deg, ${ACCENT} 0%, ${ACCENT}00 100%);
}
.dmedal {
  width: 52px; height: 52px;
  border-radius: 50%;
  display: flex; align-items: center; justify-content: center;
  color: #ffffff;
  font-family: var(--mk-heading-font, var(--font-cinzel)), serif;
  font-weight: 800;
  font-size: 15px;
  letter-spacing: 0.5px;
  box-shadow: 0 2px 7px rgba(0,0,0,0.22), inset 0 0 0 3px rgba(255,255,255,0.35);
}

.cpresent { font-size: 15px; letter-spacing: 0.6px; color: ${INK}b3; margin-top: 8px; }

.cphoto {
  width: 104px; height: 104px;
  border-radius: 50%;
  object-fit: cover;
  border: 3px solid ${ACCENT};
  box-shadow: 0 2px 8px rgba(0,0,0,0.15);
  margin: 10px 0 0;
}

.cname {
  font-family: var(--mk-script-font, var(--font-signature)), cursive;
  font-size: 60px;
  line-height: 1.1;
  color: ${BRAND};
  margin-top: 6px;
  padding: 0 20px;
}
.cnameline {
  width: 440px; max-width: 72%;
  height: 1px;
  background: ${ACCENT};
  margin: 6px 0 16px;
}

.cbodytext {
  font-size: 17px;
  line-height: 1.65;
  max-width: 780px;
  color: ${INK}ee;
}
.cmeta { font-size: 14px; color: ${INK}b3; margin-top: 10px; letter-spacing: 0.4px; }

.cfooter {
  margin-top: auto;
  width: 100%;
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 24px;
}
.sig { width: 250px; text-align: center; }
.sigimg { height: 40px; object-fit: contain; margin: 0 auto 2px; display: block; }
.sigline { border-top: 1.5px solid ${INK}; margin-top: 4px; padding-top: 6px; }
.signame { font-weight: 700; font-size: 14px; color: ${INK}; min-height: 17px; }
.sigrole { font-size: 12px; color: ${INK}b3; min-height: 15px; }

.seal {
  width: var(--mk-seal-size, 92px); height: var(--mk-seal-size, 92px);
  border-radius: 50%;
  display: flex; align-items: center; justify-content: center;
  border: 2px solid ${ACCENT};
  box-shadow: inset 0 0 0 4px ${ACCENT}2e;
  flex-shrink: 0;
}
.seal img { width: 65%; height: 65%; object-fit: contain; }

/* -------- Per-design body & decoration tweaks -------- */

/* Design 3: Islamic Heritage */
.zc3 .ctitle { letter-spacing: 12px; }
.zc3 .dmedal { box-shadow: 0 2px 7px rgba(0,0,0,0.22), inset 0 0 0 3px rgba(255,255,255,0.45); }
.zc3 .cname { color: ${BRAND}; }

/* Design 4: Sports Champion — header sits on the brand banner */
.zc4 .sportband { height: 206px; }
.zc4 .clogo { height: calc(var(--mk-logo-size, 72px) * 0.9); }
.zc4 .ctitle { color: #ffffff; letter-spacing: 12px; }
.zc4 .csub { color: #ffffffd9; filter: none; }
.zc4 .cdivider { gap: 6px; margin-top: 22px; }
.zc4 .dline { display: none; }
.zc4 .laurel { height: 88px; }
.zc4 .dmedal {
  width: 64px; height: 64px; font-size: 17px;
  box-shadow: 0 3px 9px rgba(0,0,0,0.28), inset 0 0 0 4px rgba(255,255,255,0.4);
}
.zc4 .cname { color: ${BRAND700}; }

/* Design 5: Festive Celebration */
.zc5 .cbody { top: 112px; }
.zc5 .ctitle { color: ${BRAND}; }
.zc5 .cname { color: ${ACCENT}; filter: brightness(0.86); }
.zc5 .dmedal { box-shadow: 0 2px 7px rgba(0,0,0,0.2), inset 0 0 0 3px rgba(255,255,255,0.4); }

/* Design 6: Modern Minimal — clear the left band */
.zc6 .cbody { left: 176px; right: 60px; align-items: flex-start; text-align: left; }
.zc6 .clogo { margin-bottom: 8px; }
.zc6 .ctitle { font-size: 46px; letter-spacing: 7px; }
.zc6 .cdivider { margin-left: 0; }
.zc6 .cdivider .dline:first-child { display: none; }
.zc6 .cnameline { margin-left: 0; }
.zc6 .cfooter { justify-content: flex-start; gap: 60px; }
.zc6 .sig:first-child { text-align: left; }
.zc6 .seal { margin-left: auto; }
`;
}
