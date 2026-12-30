"use client";

import { useCallback, useMemo, useRef, useState } from "react";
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
import { FileText, LayoutTemplate, Stamp } from "lucide-react";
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

/**
 * Letter / certificate generator (admin only).
 *
 * Produce official school documents — Bonafide Certificate, Transfer
 * Certificate (TC), Conduct Certificate, or a free-form letter — on a printed
 * letterhead. Fill the details, the body text is written automatically (or
 * overridden), then download a high-res PNG.
 *
 * Nothing is stored — every document is generated on the fly.
 */

type DocType = "bonafide" | "tc" | "conduct" | "custom";

const DOC_TYPES: { id: DocType; name: string; title: string }[] = [
  { id: "bonafide", name: "Bonafide", title: "BONAFIDE CERTIFICATE" },
  { id: "tc", name: "Transfer (TC)", title: "TRANSFER CERTIFICATE" },
  { id: "conduct", name: "Conduct", title: "CONDUCT CERTIFICATE" },
  { id: "custom", name: "Letter", title: "" },
];

type DesignId = 1 | 2 | 3;

const DESIGNS: { id: DesignId; name: string; hint: string }[] = [
  { id: 1, name: "Classic", hint: "Clean, no border" },
  { id: 2, name: "Bordered", hint: "Double frame border" },
  { id: 3, name: "Modern Letterhead", hint: "Brand side rule accent" },
];

const LETTER_BG = "#ffffff";

type Gender = "male" | "female";

type LetterBranding = {
  logo?: string;
  seal?: string;
};

type LetterData = {
  design: DesignId;
  docType: DocType;
  schoolName: string;
  address: string;
  phone: string;
  email: string;

  refNo: string;
  date: string;
  place: string;

  name: string;
  gender: Gender;
  guardian: string;
  motherName: string;
  klass: string;
  admissionNo: string;
  dob: string;
  academicYear: string;
  nationality: string;
  religion: string;
  dateOfAdmission: string;
  dateOfLeaving: string;
  classStudying: string;
  reason: string;
  conduct: string;
  purpose: string;
  qualified: string;
  feesDue: string;

  customTitle: string;
  customBody: string;

  signName: string;
  signRole: string;
  signImg: string | null;
  branding: LetterBranding;
};

function pron(g: Gender) {
  return g === "female"
    ? { sub: "She", subl: "she", pos: "her", child: "daughter", obj: "her" }
    : { sub: "He", subl: "he", pos: "his", child: "son", obj: "him" };
}

function docTitle(d: LetterData): string {
  if (d.docType === "custom") return d.customTitle.trim().toUpperCase();
  return DOC_TYPES.find((t) => t.id === d.docType)?.title ?? "";
}

function bonafideBody(d: LetterData): string {
  const p = pron(d.gender);
  const name = d.name.trim() || "________";
  const guardian = d.guardian.trim() || "________";
  const klass = d.klass.trim() || "____";
  const year = d.academicYear.trim() || "____";
  let s = `This is to certify that ${name}, ${p.child} of ${guardian}`;
  if (d.admissionNo.trim()) s += `, bearing Admission No. ${d.admissionNo.trim()},`;
  s += ` is a bonafide student of this school studying in Class ${klass} during the academic year ${year}.`;
  if (d.dob.trim()) s += ` As per the school records, ${p.pos} date of birth is ${d.dob.trim()}.`;
  s += ` ${p.sub} bears a good moral character and conduct.`;
  const purpose = d.purpose.trim();
  s += ` This certificate is issued ${purpose ? `for the purpose of ${purpose}` : "on request"}.`;
  return s;
}

function conductBody(d: LetterData): string {
  const p = pron(d.gender);
  const name = d.name.trim() || "________";
  const guardian = d.guardian.trim() || "________";
  const klass = d.klass.trim() || "____";
  const year = d.academicYear.trim() || "____";
  const conduct = d.conduct.trim() || "good";
  let s = `This is to certify that ${name}, ${p.child} of ${guardian}, was a student of Class ${klass} in this school during the academic year ${year}.`;
  s += ` During ${p.pos} period of study, ${p.pos} conduct and character were found to be ${conduct}.`;
  s += ` ${p.sub} was sincere and well-behaved in all school activities.`;
  s += ` We wish ${p.obj} all success in ${p.pos} future endeavours.`;
  return s;
}

/* ------------------------------ Document view --------------------------- */

function tcFields(d: LetterData): { n: number; label: string; value: string }[] {
  return [
    { n: 1, label: "Admission Number", value: d.admissionNo.trim() || "—" },
    { n: 2, label: "Name of the Pupil", value: d.name.trim() || "—" },
    { n: 3, label: "Father's / Guardian's Name", value: d.guardian.trim() || "—" },
    { n: 4, label: "Mother's Name", value: d.motherName.trim() || "—" },
    { n: 5, label: "Nationality", value: d.nationality.trim() || "Indian" },
    { n: 6, label: "Religion", value: d.religion.trim() || "—" },
    { n: 7, label: "Date of Birth", value: d.dob.trim() || "—" },
    { n: 8, label: "Date of Admission", value: d.dateOfAdmission.trim() || "—" },
    { n: 9, label: "Class in which studying", value: d.classStudying.trim() || d.klass.trim() || "—" },
    { n: 10, label: "Date of Leaving the School", value: d.dateOfLeaving.trim() || "—" },
    { n: 11, label: "Reason for Leaving", value: d.reason.trim() || "—" },
    { n: 12, label: "Conduct and Character", value: d.conduct.trim() || "Good" },
    { n: 13, label: "Qualified for Promotion", value: d.qualified.trim() || "Yes" },
    { n: 14, label: "Any Fees Due", value: d.feesDue.trim() || "Nil" },
  ];
}

function LetterDoc({ data }: { data: LetterData }) {
  const d = data.design;
  const title = docTitle(data);
  const b = data.branding;

  let body: React.ReactNode = null;
  if (data.docType === "custom") {
    body = (
      <div className="ldbody" data-edit="body">
        {data.customBody.trim()
          ? data.customBody.split(/\n{2,}/).map((para, i) => <p key={i}>{para}</p>)
          : <p className="ldph">Type the letter content on the left…</p>}
      </div>
    );
  } else if (data.docType === "tc") {
    body = (
      <div className="ldtc" data-edit="body">
        <table className="ldtctable">
          <tbody>
            {tcFields(data).map((f) => (
              <tr key={f.n}>
                <td className="ldtcn">{f.n}.</td>
                <td className="ldtclabel">{f.label}</td>
                <td className="ldtcsep">:</td>
                <td className="ldtcval">{f.value}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="ldtcnote">
          Certified that the above particulars are correct as per the records of this institution.
        </p>
      </div>
    );
  } else if (data.docType === "bonafide") {
    body = (
      <div className="ldbody" data-edit="body">
        <p>{bonafideBody(data)}</p>
      </div>
    );
  } else {
    body = (
      <div className="ldbody" data-edit="body">
        <p>{conductBody(data)}</p>
      </div>
    );
  }

  return (
    <div className={`zletter zl${d}`} data-edit="canvas">
      <div className="frameA" />

      {/* Letterhead */}
      <div className="ldhead">
        {b.logo && <img className="ldlogo" src={b.logo} alt={data.schoolName} data-edit="logo" />}
        <div className="ldschool" data-edit="school">{data.schoolName}</div>
        <div className="ldcontact" data-edit="contact">
          {[data.address.trim(), data.phone.trim() ? `Ph: ${data.phone.trim()}` : "", data.email.trim()]
            .filter(Boolean)
            .join("  •  ")}
        </div>
      </div>
      <div className="ldrule" />

      {/* Ref + date */}
      <div className="ldmeta" data-edit="meta">
        <span>{data.refNo.trim() ? `Ref: ${data.refNo.trim()}` : " "}</span>
        <span>{data.date.trim() ? `Date: ${data.date.trim()}` : " "}</span>
      </div>

      {title && <div className="ldtitle" data-edit="title">{title}</div>}

      {body}

      {/* Signature */}
      <div className="ldsignwrap">
        <div className="ldplace" data-edit="place">
          {data.place.trim() && <div>Place: {data.place.trim()}</div>}
          {data.date.trim() && <div>Date: {data.date.trim()}</div>}
        </div>
        <div className="ldsign" data-edit="sign">
          {data.signImg && <img className="ldsignimg" src={data.signImg} alt="" />}
          <div className="ldsignline" />
          <div className="ldsignname">{data.signName.trim() || "Principal"}</div>
          <div className="ldsignrole">{data.signRole.trim() || "Principal"}</div>
        </div>
      </div>

      {b.seal && (
        <div className="ldseal" data-edit="seal">
          <img src={b.seal} alt="" />
        </div>
      )}
    </div>
  );
}

/* ------------------------------ Helpers -------------------------------- */

function slugify(s: string) {
  return s.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "") || "document";
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(String(fr.result));
    fr.onerror = reject;
    fr.readAsDataURL(file);
  });
}

/* ------------------------------ Component ------------------------------ */

const W = 794;
const H = 1123;

export default function LetterGenerator({
  schoolName: schoolNameDefault,
  address: addressDefault,
  phone: phoneDefault,
  email: emailDefault,
}: {
  schoolName?: string;
  address?: string;
  phone?: string;
  email?: string;
}) {
  const { toast } = useToast();
  const branding = useMakerBranding();

  const [design, setDesign] = useState<DesignId>(1);
  const [docType, setDocType] = useState<DocType>("bonafide");

  const [schoolName, setSchoolName] = useState(schoolNameDefault ?? "");
  const [address, setAddress] = useState(addressDefault ?? "");
  const [phone, setPhone] = useState(phoneDefault ?? "");
  const [email, setEmail] = useState(emailDefault ?? "");
  const [identityTouched, setIdentityTouched] = useState(
    Boolean(schoolNameDefault || addressDefault || phoneDefault || emailDefault),
  );

  const [refNo, setRefNo] = useState("");
  const [date, setDate] = useState("");
  const [place, setPlace] = useState("");

  const [name, setName] = useState("");
  const [gender, setGender] = useState<Gender>("male");
  const [guardian, setGuardian] = useState("");
  const [motherName, setMotherName] = useState("");
  const [klass, setKlass] = useState("");
  const [admissionNo, setAdmissionNo] = useState("");
  const [dob, setDob] = useState("");
  const [academicYear, setAcademicYear] = useState("2025-26");
  const [nationality, setNationality] = useState("Indian");
  const [religion, setReligion] = useState("");
  const [dateOfAdmission, setDateOfAdmission] = useState("");
  const [dateOfLeaving, setDateOfLeaving] = useState("");
  const [classStudying, setClassStudying] = useState("");
  const [reason, setReason] = useState("");
  const [conduct, setConduct] = useState("Good");
  const [purpose, setPurpose] = useState("");
  const [qualified, setQualified] = useState("Yes");
  const [feesDue, setFeesDue] = useState("Nil");

  const [customTitle, setCustomTitle] = useState("");
  const [customBody, setCustomBody] = useState("");

  const [signName, setSignName] = useState("");
  const [signRole, setSignRole] = useState("Principal");
  const [signImg, setSignImg] = useState<string | null>(null);

  const [themeParams, setThemeParams] = useState<MakerThemeParams>({});
  const [brandOverrides, setBrandOverrides] = useState<BrandOverrides>({});

  const docRef = useRef<HTMLDivElement>(null);

  const effectiveSchoolName = identityTouched ? schoolName : branding.schoolName;
  const effectiveAddress = identityTouched ? address : branding.address;
  const effectivePhone = identityTouched ? phone : branding.phone;
  const effectiveEmail = identityTouched ? email : branding.email;

  const theme = useMemo(
    () => resolveMakerTheme(themeParams, branding.primaryColor),
    [themeParams, branding.primaryColor],
  );
  const bg = theme.bg ?? LETTER_BG;
  const css = useMemo(() => letterCss(theme), [theme]);
  const themeVars = useMemo(() => makerThemeCssVars(theme), [theme]);

  const docBranding: LetterBranding = useMemo(
    () => ({
      logo: brandOverrides.logo?.url ?? branding.logo.url,
      seal: brandOverrides.seal?.url ?? branding.seal.url,
    }),
    [branding, brandOverrides],
  );

  const sizeVars = useMemo(() => {
    const v: Record<string, string> = { ...themeVars };
    const logoH = brandOverrides.logo?.height ?? branding.logo.height;
    if (logoH) v["--mk-logo-size"] = `${logoH}px`;
    return v;
  }, [themeVars, branding, brandOverrides]);

  const { capturePng, downloadPng, busy } = useMakerExport(docRef, { pixelRatio: 3 });

  const data: LetterData = useMemo(
    () => ({
      design, docType, schoolName: effectiveSchoolName, address: effectiveAddress,
      phone: effectivePhone, email: effectiveEmail,
      refNo, date, place,
      name, gender, guardian, motherName, klass, admissionNo, dob, academicYear,
      nationality, religion, dateOfAdmission, dateOfLeaving, classStudying,
      reason, conduct, purpose, qualified, feesDue,
      customTitle, customBody, signName, signRole, signImg,
      branding: docBranding,
    }),
    [
      design, docType, effectiveSchoolName, effectiveAddress, effectivePhone, effectiveEmail,
      refNo, date, place,
      name, gender, guardian, motherName, klass, admissionNo, dob, academicYear,
      nationality, religion, dateOfAdmission, dateOfLeaving, classStudying,
      reason, conduct, purpose, qualified, feesDue, customTitle, customBody,
      signName, signRole, signImg, docBranding,
    ],
  );

  const onSign = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (f) setSignImg(await fileToDataUrl(f));
  }, []);

  const fillFromStudent = useCallback((s: StudentDTO) => {
    setName(s.name);
    if (s.gender === "male" || s.gender === "female") setGender(s.gender);
    setGuardian(s.fatherName);
    setMotherName(s.motherName);
    setKlass(s.klass);
    setClassStudying(s.klass);
    setAdmissionNo(s.admissionNo);
    setDob(s.dob);
  }, []);

  const fillFromSignatory = useCallback((s: StaffDTO) => {
    setSignName(s.name);
    setSignRole(s.designation || "Principal");
    setSignImg(s.signature);
  }, []);

  const onDownload = useCallback(async () => {
    try {
      await downloadPng(`${brandSlug()}-${docType}-${slugify(name)}.png`, bg);
    } catch (err) {
      console.error(err);
      toast({
        title: "Could not generate the document",
        description: "Please try again. If a logo was just changed, wait a moment for it to load.",
        variant: "destructive",
      });
    }
  }, [downloadPng, docType, name, bg, toast]);

  const inputCls = makerInputCls;

  const isTc = docType === "tc";
  const isCustom = docType === "custom";

  /* --------------------- Canva-style canvas editing -------------------- */

  const elements = useMemo<EditableDef[]>(
    () => [
      { id: "canvas", label: "Letter", kind: "canvas", locked: true },
      {
        id: "logo",
        label: "Logo",
        kind: "image",
        image: { set: (url) => setBrandOverrides((p) => ({ ...p, logo: { ...(p.logo ?? {}), url } })) },
      },
      {
        id: "school",
        label: "School name",
        kind: "text",
        text: {
          value: effectiveSchoolName,
          set: (v) => {
            setIdentityTouched(true);
            setSchoolName(v);
            setAddress(effectiveAddress);
            setPhone(effectivePhone);
            setEmail(effectiveEmail);
          },
        },
      },
      { id: "contact", label: "Contact line", kind: "text" },
      { id: "meta", label: "Ref & date", kind: "text" },
      {
        id: "title",
        label: "Title",
        kind: "text",
        text: isCustom ? { value: customTitle, set: setCustomTitle } : undefined,
      },
      {
        id: "body",
        label: "Body",
        kind: "text",
        text: isCustom ? { value: customBody, set: setCustomBody, multiline: true } : undefined,
      },
      { id: "place", label: "Place & date", kind: "text" },
      { id: "sign", label: "Signature", kind: "block" },
      {
        id: "seal",
        label: "Seal",
        kind: "image",
        image: { set: (url) => setBrandOverrides((p) => ({ ...p, seal: { ...(p.seal ?? {}), url } })) },
      },
    ],
    [
      isCustom, customTitle, customBody, effectiveSchoolName, effectiveAddress,
      effectivePhone, effectiveEmail,
    ],
  );

  const editor = useEditor(`${design}-${docType}`, elements);

  const onThemeColor = useCallback(
    (key: ThemeColorKey, v: string) => setThemeParams((p) => ({ ...p, [key]: v })),
    [],
  );

  /* --------------------------- Save / projects ------------------------- */

  const project = useMakerProject("letter", {
    deriveName: () => {
      const t = DOC_TYPES.find((x) => x.id === docType)?.name ?? "document";
      return name.trim() ? `${name.trim()} — ${t}` : `Untitled ${t.toLowerCase()}`;
    },
    getSnapshot: () => ({
      design, docType, schoolName, address, phone, email, identityTouched,
      refNo, date, place, name, gender, guardian, motherName, klass, admissionNo,
      dob, academicYear, nationality, religion, dateOfAdmission, dateOfLeaving,
      classStudying, reason, conduct, purpose, qualified, feesDue,
      customTitle, customBody, signName, signRole, signImg,
      themeParams, brandOverrides, editor: editor.serialize(),
    }),
    applySnapshot: (s: any) => {
      setDesign(s.design ?? 1);
      setDocType(s.docType ?? "bonafide");
      setSchoolName(s.schoolName ?? "");
      setAddress(s.address ?? "");
      setPhone(s.phone ?? "");
      setEmail(s.email ?? "");
      setIdentityTouched(!!s.identityTouched);
      setRefNo(s.refNo ?? "");
      setDate(s.date ?? "");
      setPlace(s.place ?? "");
      setName(s.name ?? "");
      setGender(s.gender ?? "male");
      setGuardian(s.guardian ?? "");
      setMotherName(s.motherName ?? "");
      setKlass(s.klass ?? "");
      setAdmissionNo(s.admissionNo ?? "");
      setDob(s.dob ?? "");
      setAcademicYear(s.academicYear ?? "2025-26");
      setNationality(s.nationality ?? "Indian");
      setReligion(s.religion ?? "");
      setDateOfAdmission(s.dateOfAdmission ?? "");
      setDateOfLeaving(s.dateOfLeaving ?? "");
      setClassStudying(s.classStudying ?? "");
      setReason(s.reason ?? "");
      setConduct(s.conduct ?? "Good");
      setPurpose(s.purpose ?? "");
      setQualified(s.qualified ?? "Yes");
      setFeesDue(s.feesDue ?? "Nil");
      setCustomTitle(s.customTitle ?? "");
      setCustomBody(s.customBody ?? "");
      setSignName(s.signName ?? "");
      setSignRole(s.signRole ?? "Principal");
      setSignImg(s.signImg ?? null);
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
      title="Letter / TC"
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
          {/* Document type & design */}
          <MakerSection title="Document & design">
            <div className="mt-4">
              <span className="mb-2 block text-sm font-medium text-ink/70">Document type</span>
              <div className="grid grid-cols-2 gap-2">
                {DOC_TYPES.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setDocType(t.id)}
                    className={`rounded-xl border px-3 py-2 text-[13px] font-semibold transition-all ${
                      docType === t.id ? "border-brand bg-brand/[0.05] ring-1 ring-brand/25" : "border-black/10 bg-white hover:border-brand/30 hover:shadow-sm"
                    }`}
                  >
                    {t.name}
                  </button>
                ))}
              </div>
            </div>
            <div className="mt-4">
              <span className="mb-2 block text-sm font-medium text-ink/70">Letterhead style</span>
              <DesignPicker options={DESIGNS} value={design} onChange={(id) => setDesign(id as DesignId)} />
            </div>
          </MakerSection>

          {/* Theme */}
          <ThemeControls
            maker="letter"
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
          {/* Letterhead details */}
          <MakerSection title="Letterhead">
            <label className="mt-4 block">
              <span className="mb-1 block text-sm font-medium text-ink/70">School name</span>
              <input
                type="text"
                value={effectiveSchoolName}
                onChange={(e) => {
                  setIdentityTouched(true);
                  setSchoolName(e.target.value);
                  setAddress(effectiveAddress);
                  setPhone(effectivePhone);
                  setEmail(effectiveEmail);
                }}
                className={inputCls}
              />
            </label>
            <label className="mt-4 block">
              <span className="mb-1 block text-sm font-medium text-ink/70">Address</span>
              <input
                type="text"
                value={effectiveAddress}
                onChange={(e) => {
                  setIdentityTouched(true);
                  setSchoolName(effectiveSchoolName);
                  setAddress(e.target.value);
                  setPhone(effectivePhone);
                  setEmail(effectiveEmail);
                }}
                placeholder="City, District, PIN"
                className={inputCls}
              />
            </label>
            <div className="mt-4 grid grid-cols-2 gap-3">
              <label className="block">
                <span className="mb-1 block text-sm font-medium text-ink/70">Phone</span>
                <input
                  type="text"
                  value={effectivePhone}
                  onChange={(e) => {
                    setIdentityTouched(true);
                    setSchoolName(effectiveSchoolName);
                    setAddress(effectiveAddress);
                    setPhone(e.target.value);
                    setEmail(effectiveEmail);
                  }}
                  className={inputCls}
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-sm font-medium text-ink/70">Email</span>
                <input
                  type="text"
                  value={effectiveEmail}
                  onChange={(e) => {
                    setIdentityTouched(true);
                    setSchoolName(effectiveSchoolName);
                    setAddress(effectiveAddress);
                    setPhone(effectivePhone);
                    setEmail(e.target.value);
                  }}
                  className={inputCls}
                />
              </label>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-3">
              <label className="block">
                <span className="mb-1 block text-sm font-medium text-ink/70">Ref No.</span>
                <input type="text" value={refNo} onChange={(e) => setRefNo(e.target.value)} placeholder="ZGS/2026/045" className={inputCls} />
              </label>
              <label className="block">
                <span className="mb-1 block text-sm font-medium text-ink/70">Date</span>
                <input type="text" value={date} onChange={(e) => setDate(e.target.value)} placeholder="08 June 2026" className={inputCls} />
              </label>
            </div>
          </MakerSection>

          {/* Custom letter body */}
          {isCustom ? (
            <MakerSection title="Letter content">
              <label className="mt-4 block">
                <span className="mb-1 block text-sm font-medium text-ink/70">Title / subject</span>
                <input type="text" value={customTitle} onChange={(e) => setCustomTitle(e.target.value)} placeholder="e.g. To Whomsoever It May Concern" className={inputCls} />
              </label>
              <label className="mt-4 block">
                <span className="mb-1 block text-sm font-medium text-ink/70">Body (blank line = new paragraph)</span>
                <textarea value={customBody} onChange={(e) => setCustomBody(e.target.value)} rows={8} placeholder="Write the letter here…" className={inputCls} />
              </label>
            </MakerSection>
          ) : (
            <MakerSection title="Student details">
              <div className="mt-4">
                <StudentPicker onPick={fillFromStudent} />
              </div>
              <div className="mt-4 grid grid-cols-[1fr_auto] gap-3">
                <label className="block">
                  <span className="mb-1 block text-sm font-medium text-ink/70">Student name</span>
                  <input type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder="Full name" className={inputCls} />
                </label>
                <label className="block">
                  <span className="mb-1 block text-sm font-medium text-ink/70">Gender</span>
                  <select value={gender} onChange={(e) => setGender(e.target.value as Gender)} className={`${inputCls} w-28`}>
                    <option value="male">Male</option>
                    <option value="female">Female</option>
                  </select>
                </label>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="mb-1 block text-sm font-medium text-ink/70">Father / Guardian</span>
                  <input type="text" value={guardian} onChange={(e) => setGuardian(e.target.value)} placeholder="Guardian name" className={inputCls} />
                </label>
                <label className="block">
                  <span className="mb-1 block text-sm font-medium text-ink/70">Class</span>
                  <input type="text" value={klass} onChange={(e) => setKlass(e.target.value)} placeholder="6 B" className={inputCls} />
                </label>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="mb-1 block text-sm font-medium text-ink/70">Admission No.</span>
                  <input type="text" value={admissionNo} onChange={(e) => setAdmissionNo(e.target.value)} placeholder="ZGS-2026-118" className={inputCls} />
                </label>
                <label className="block">
                  <span className="mb-1 block text-sm font-medium text-ink/70">Date of Birth</span>
                  <input type="text" value={dob} onChange={(e) => setDob(e.target.value)} placeholder="07-08-2014" className={inputCls} />
                </label>
              </div>
              <label className="mt-4 block">
                <span className="mb-1 block text-sm font-medium text-ink/70">Academic year</span>
                <input type="text" value={academicYear} onChange={(e) => setAcademicYear(e.target.value)} placeholder="2025-26" className={inputCls} />
              </label>

              {docType === "bonafide" && (
                <label className="mt-4 block">
                  <span className="mb-1 block text-sm font-medium text-ink/70">Purpose <span className="text-ink/40">(optional)</span></span>
                  <input type="text" value={purpose} onChange={(e) => setPurpose(e.target.value)} placeholder="bank account opening / scholarship …" className={inputCls} />
                </label>
              )}

              {docType === "conduct" && (
                <label className="mt-4 block">
                  <span className="mb-1 block text-sm font-medium text-ink/70">Conduct</span>
                  <input type="text" value={conduct} onChange={(e) => setConduct(e.target.value)} placeholder="excellent / good / satisfactory" className={inputCls} />
                </label>
              )}

              {isTc && (
                <>
                  <div className="mt-4 grid grid-cols-2 gap-3">
                    <label className="block">
                      <span className="mb-1 block text-sm font-medium text-ink/70">Mother&apos;s name</span>
                      <input type="text" value={motherName} onChange={(e) => setMotherName(e.target.value)} className={inputCls} />
                    </label>
                    <label className="block">
                      <span className="mb-1 block text-sm font-medium text-ink/70">Religion</span>
                      <input type="text" value={religion} onChange={(e) => setReligion(e.target.value)} className={inputCls} />
                    </label>
                  </div>
                  <div className="mt-4 grid grid-cols-2 gap-3">
                    <label className="block">
                      <span className="mb-1 block text-sm font-medium text-ink/70">Nationality</span>
                      <input type="text" value={nationality} onChange={(e) => setNationality(e.target.value)} className={inputCls} />
                    </label>
                    <label className="block">
                      <span className="mb-1 block text-sm font-medium text-ink/70">Class studying</span>
                      <input type="text" value={classStudying} onChange={(e) => setClassStudying(e.target.value)} placeholder="6 B" className={inputCls} />
                    </label>
                  </div>
                  <div className="mt-4 grid grid-cols-2 gap-3">
                    <label className="block">
                      <span className="mb-1 block text-sm font-medium text-ink/70">Date of admission</span>
                      <input type="text" value={dateOfAdmission} onChange={(e) => setDateOfAdmission(e.target.value)} placeholder="01-06-2022" className={inputCls} />
                    </label>
                    <label className="block">
                      <span className="mb-1 block text-sm font-medium text-ink/70">Date of leaving</span>
                      <input type="text" value={dateOfLeaving} onChange={(e) => setDateOfLeaving(e.target.value)} placeholder="31-03-2026" className={inputCls} />
                    </label>
                  </div>
                  <label className="mt-4 block">
                    <span className="mb-1 block text-sm font-medium text-ink/70">Reason for leaving</span>
                    <input type="text" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="At parent's request / relocation" className={inputCls} />
                  </label>
                  <div className="mt-4 grid grid-cols-3 gap-3">
                    <label className="block">
                      <span className="mb-1 block text-sm font-medium text-ink/70">Conduct</span>
                      <input type="text" value={conduct} onChange={(e) => setConduct(e.target.value)} className={inputCls} />
                    </label>
                    <label className="block">
                      <span className="mb-1 block text-sm font-medium text-ink/70">Promotion</span>
                      <input type="text" value={qualified} onChange={(e) => setQualified(e.target.value)} className={inputCls} />
                    </label>
                    <label className="block">
                      <span className="mb-1 block text-sm font-medium text-ink/70">Fees due</span>
                      <input type="text" value={feesDue} onChange={(e) => setFeesDue(e.target.value)} className={inputCls} />
                    </label>
                  </div>
                </>
              )}
            </MakerSection>
          )}

          {/* Signatory */}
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
          <BrandAssetPanel overrides={brandOverrides} onOverridesChange={setBrandOverrides} kinds={["logo", "seal"]} />

          <MakerSection title="Signatory & place">
            <div className="mt-4">
              <SignatoryPicker onPick={fillFromSignatory} />
            </div>
            <div className="mt-4 grid grid-cols-2 gap-3">
              <label className="block">
                <span className="mb-1 block text-sm font-medium text-ink/70">Name <span className="text-ink/40">(optional)</span></span>
                <input type="text" value={signName} onChange={(e) => setSignName(e.target.value)} placeholder="Dr. Shameer Babu" className={inputCls} />
              </label>
              <label className="block">
                <span className="mb-1 block text-sm font-medium text-ink/70">Designation</span>
                <input type="text" value={signRole} onChange={(e) => setSignRole(e.target.value)} placeholder="Principal" className={inputCls} />
              </label>
            </div>
            <label className="mt-4 block">
              <span className="mb-1 block text-sm font-medium text-ink/70">Place <span className="text-ink/40">(optional)</span></span>
              <input type="text" value={place} onChange={(e) => setPlace(e.target.value)} placeholder="Kozhikode" className={inputCls} />
            </label>
            <div className="mt-3 flex items-center gap-3">
              <label className="cursor-pointer rounded-full border border-brand/40 px-3 py-1.5 text-xs font-medium text-brand transition hover:bg-brand/5">
                {signImg ? "Change signature" : "Upload signature"}
                <input type="file" accept="image/*" onChange={onSign} className="hidden" />
              </label>
              {signImg && (
                <>
                  <img src={signImg} alt="" className="h-8 object-contain" />
                  <button type="button" onClick={() => setSignImg(null)} className="text-xs font-medium text-red-600 hover:underline">
                    Remove
                  </button>
                </>
              )}
            </div>
          </MakerSection>

        </>
          ),
        },
      ]}
    >
      <EditorCanvas
        ref={docRef}
        width={W}
        height={H}
        css={css}
        themeVars={sizeVars}
        editor={editor}
        theme={theme}
        bgDefault={LETTER_BG}
        onThemeColor={onThemeColor}
      >
        <LetterDoc data={data} />
      </EditorCanvas>
    </EditorShell>
  );
}

/* -------------------------------- Styles ------------------------------- */

/** Design stylesheet, parameterized by the resolved theme (memoized per theme). */
function letterCss(t: ResolvedMakerTheme): string {
  const BRAND = t.brand;
  const BRAND700 = t.brand700;
  const ACCENT = t.accent;
  const INK = t.ink;

  return `
.zletter {
  position: relative;
  width: 794px;
  height: 1123px;
  box-sizing: border-box;
  background: var(--mk-bg, #ffffff);
  font-family: var(--mk-body-font, var(--font-inter)), system-ui, sans-serif;
  color: ${INK};
  overflow: hidden;
}
.zletter * { box-sizing: border-box; }

.ldhead { position: relative; z-index: 2; text-align: center; }
.ldlogo { height: var(--mk-logo-size, 78px); width: auto; object-fit: contain; margin: 0 auto 10px; display: block; }
.ldschool { font-family: var(--mk-heading-font, var(--font-cinzel)), serif; font-weight: 700; font-size: 32px; color: ${BRAND}; letter-spacing: 0.5px; }
.ldcontact { font-size: 13.5px; color: #4a4047; margin-top: 7px; }
.ldrule { position: relative; z-index: 2; height: 3px; background: linear-gradient(90deg, ${BRAND}, ${ACCENT}, ${BRAND}); margin: 16px 0 0; border-radius: 2px; }

.ldmeta { position: relative; z-index: 2; display: flex; justify-content: space-between; font-size: 15px; font-weight: 600; margin-top: 22px; }

.ldtitle {
  position: relative; z-index: 2; text-align: center; font-weight: 800;
  font-size: 23px; letter-spacing: 2px; color: ${BRAND}; margin-top: 26px;
  text-decoration: underline; text-underline-offset: 6px; text-decoration-color: ${ACCENT};
}

.ldbody { position: relative; z-index: 2; margin-top: 30px; font-size: 18px; line-height: 2.05; text-align: justify; }
.ldbody p { margin: 0 0 18px; }
.ldph { color: #aaa; font-style: italic; }

.ldtc { position: relative; z-index: 2; margin-top: 26px; }
.ldtctable { width: 100%; border-collapse: collapse; font-size: 16.5px; }
.ldtctable td { padding: 7px 4px; vertical-align: top; }
.ldtcn { width: 30px; color: ${BRAND}; font-weight: 700; }
.ldtclabel { width: 290px; font-weight: 600; color: #3a3137; }
.ldtcsep { width: 18px; }
.ldtcval { font-weight: 600; border-bottom: 1px dotted #b9aea5; }
.ldtcnote { margin-top: 22px; font-size: 16.5px; line-height: 1.9; font-style: italic; }

.ldsignwrap { position: absolute; z-index: 2; left: 64px; right: 64px; bottom: 96px; display: flex; align-items: flex-end; justify-content: space-between; }
.ldplace { font-size: 15px; font-weight: 600; line-height: 1.7; }
.ldsign { text-align: center; }
.ldsignimg { height: 52px; object-fit: contain; display: block; margin: 0 auto -4px; }
.ldsignline { width: 210px; border-top: 1.5px solid ${INK}; margin-bottom: 6px; }
.ldsignname { font-size: 16px; font-weight: 700; }
.ldsignrole { font-size: 14px; color: #4a4047; }

.ldseal { position: absolute; z-index: 1; opacity: 0.05; left: 50%; top: 54%; transform: translate(-50%, -50%); pointer-events: none; }
.ldseal img { width: 420px; height: 420px; object-fit: contain; }

/* ---- Classic ---- */
.zl1 { padding: 56px 64px; }
.zl1 .frameA { display: none; }

/* ---- Bordered ---- */
.zl2 { padding: 64px 72px; }
.zl2 .frameA { position: absolute; inset: 24px; border: 2px solid ${BRAND}; border-radius: 4px; z-index: 0; }
.zl2 .frameA::after { content: ""; position: absolute; inset: 6px; border: 1px solid ${ACCENT}; border-radius: 2px; }

/* ---- Modern Letterhead ---- */
.zl3 { padding: 56px 64px 56px 90px; }
.zl3 .frameA { position: absolute; left: 0; top: 0; bottom: 0; width: 14px; z-index: 0; background: linear-gradient(180deg, ${BRAND}, ${BRAND700}); }
.zl3 .ldhead { text-align: left; }
.zl3 .ldlogo { margin: 0 0 10px; }
.zl3 .ldschool, .zl3 .ldcontact, .zl3 .ldtitle { text-align: left; }
.zl3 .ldrule { background: linear-gradient(90deg, ${BRAND}, ${ACCENT}); }
`;
}
