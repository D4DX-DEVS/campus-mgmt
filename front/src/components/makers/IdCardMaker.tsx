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
 * ID card maker / downloader (admin only).
 *
 * Generate student and staff identity cards. Fill the details, add a photo,
 * choose a design and theme, adjust which fields appear (and their order),
 * then download a high-res PNG. Bulk mode: upload an Excel sheet and every
 * row is delivered together as one ZIP.
 *
 * Nothing is stored — every card is generated on the fly. Saved custom
 * themes (colours, fonts, field layout) live org-wide via /api/maker-themes.
 */

type CardType = "student" | "staff";
type DesignId = 1 | 2 | 3 | 4 | 5 | 6 | 7;

const DESIGNS: { id: DesignId; name: string; hint: string }[] = [
  { id: 1, name: "Classic Band", hint: "Brand header & accent type bar" },
  { id: 2, name: "Gold Elegant", hint: "Cream with double frame — formal" },
  { id: 3, name: "Modern Band", hint: "Brand side accent — minimal" },
  { id: 4, name: "Split Panel", hint: "Brand top panel, white body" },
  { id: 5, name: "Wave Header", hint: "Curved brand header — friendly" },
  { id: 6, name: "Minimal Outline", hint: "Thin outline, airy — modern" },
  { id: 7, name: "Corner Badge", hint: "Diagonal corner accents — sporty" },
];

const CARD_BG: Record<DesignId, string> = {
  1: "#FFFFFF",
  2: "#F6F1E7",
  3: "#FFFFFF",
  4: "#FFFFFF",
  5: "#FFFFFF",
  6: "#FFFFFF",
  7: "#FFFFFF",
};

/* --------------------------- Field configuration ------------------------ */

type FieldKey = "role" | "idNo" | "dob" | "blood" | "guardian" | "contact" | "address2";

const FIELD_DEFS: { key: FieldKey; label: (t: CardType) => string; studentOnly?: boolean }[] = [
  { key: "role", label: (t) => (t === "student" ? "Class" : "Designation") },
  { key: "idNo", label: (t) => (t === "student" ? "Admission No" : "Staff ID") },
  { key: "dob", label: () => "Date of Birth" },
  { key: "blood", label: () => "Blood Group" },
  { key: "guardian", label: () => "Guardian", studentOnly: true },
  { key: "contact", label: () => "Contact" },
  { key: "address2", label: () => "Address" },
];

const DEFAULT_FIELD_ORDER: FieldKey[] = ["role", "idNo", "dob", "blood", "guardian", "contact", "address2"];

function fieldOrderFrom(params: MakerThemeParams): FieldKey[] {
  const raw = params.fieldOrder;
  if (Array.isArray(raw)) {
    const known = raw.filter((k): k is FieldKey => DEFAULT_FIELD_ORDER.includes(k as FieldKey));
    const missing = DEFAULT_FIELD_ORDER.filter((k) => !known.includes(k));
    return [...known, ...missing];
  }
  return DEFAULT_FIELD_ORDER;
}

/* ------------------------------ Data types ------------------------------ */

type IdBranding = {
  logo?: string;
  whiteLogo?: string;
  seal?: string;
};

type IdData = {
  design: DesignId;
  cardType: CardType;
  cardTitle: string; // dynamic type-bar title (empty = auto)
  schoolName: string;
  address: string;
  name: string;
  role: string; // Class (student) or Designation (staff)
  idNo: string; // Admission No / Staff ID
  dob: string;
  blood: string;
  contact: string;
  guardian: string;
  address2: string;
  validTill: string;
  photo: string | null;
  signName: string;
  signImg: string | null;
  branding: IdBranding;
  fieldOrder: FieldKey[];
  visibility: Record<string, boolean>;
};

/* ------------------------------ Card view ------------------------------- */

function IdCard({ data }: { data: IdData }) {
  const d = data.design;
  const isStudent = data.cardType === "student";
  const b = data.branding;

  const values: Record<FieldKey, string> = {
    role: data.role,
    idNo: data.idNo,
    dob: data.dob,
    blood: data.blood,
    guardian: data.guardian,
    contact: data.contact,
    address2: data.address2,
  };

  const rows = data.fieldOrder
    .map((key) => FIELD_DEFS.find((f) => f.key === key)!)
    .filter((f) => !(f.studentOnly && !isStudent))
    .filter((f) => data.visibility[f.key] !== false)
    .map((f) => ({ label: f.label(data.cardType), value: values[f.key].trim() }))
    .filter((r) => r.value);

  const title = data.cardTitle.trim() || (isStudent ? "STUDENT IDENTITY CARD" : "STAFF IDENTITY CARD");
  // Dark headers (designs 1/4/5) use the white logo variant when available.
  const logoSrc = d === 1 || d === 4 || d === 5 ? b.whiteLogo || b.logo : b.logo;

  return (
    <div className={`zid zid${d}`} data-edit="canvas">
      <div className="frameA" />
      {d === 5 && (
        <svg className="wave" viewBox="0 0 640 60" preserveAspectRatio="none" aria-hidden>
          <path d="M0,0 L640,0 L640,26 C520,62 360,10 200,34 C120,46 60,42 0,26 Z" style={{ fill: "var(--mk-brand)" }} />
        </svg>
      )}
      {d === 7 && (
        <>
          <div className="cbadge tlb" />
          <div className="cbadge brb" />
        </>
      )}

      <div className="idhead">
        {logoSrc && <img className="idlogo" src={logoSrc} alt={data.schoolName} data-edit="logo" />}
        <div className="idhtext">
          <div className="idschool" data-edit="school">{data.schoolName}</div>
          {data.address.trim() && <div className="idaddr" data-edit="address">{data.address.trim()}</div>}
        </div>
      </div>

      <div className="idtypebar" data-edit="typebar">{title}</div>

      <div className="idphoto" data-edit="photo">
        {data.photo ? (
          <img src={data.photo} alt={data.name} />
        ) : (
          <span className="idphotoph">PHOTO</span>
        )}
      </div>

      <div className="idname" data-edit="name">{data.name || "Full Name"}</div>

      <div className="idrows" data-edit="rows">
        {rows.map((r, i) => (
          <div className="idrow" key={i}>
            <span className="idlabel">{r.label}</span>
            <span className="idcolon">:</span>
            <span className="idvalue">{r.value}</span>
          </div>
        ))}
      </div>

      <div className="idfoot">
        <div className="idvalid" data-edit="valid">{data.validTill.trim() ? `Valid till ${data.validTill.trim()}` : " "}</div>
        <div className="idsign" data-edit="sign">
          {data.signImg && <img className="idsignimg" src={data.signImg} alt="" />}
          <div className="idsignline" />
          <div className="idsignrole">{data.signName.trim() || "Principal"}</div>
        </div>
      </div>

      {b.seal && (
        <div className="idseal" data-edit="seal">
          <img src={b.seal} alt="" />
        </div>
      )}
    </div>
  );
}

/* ------------------------------ Helpers --------------------------------- */

function slugify(s: string) {
  return (
    s.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "") || "id-card"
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

type BulkRow = {
  name: string;
  role: string;
  idNo: string;
  dob: string;
  blood: string;
  contact: string;
  guardian: string;
  address2: string;
};

/* ------------------------------ Component ------------------------------- */

const W = 640;
const H = 1010;

export default function IdCardMaker({
  schoolName: schoolNameDefault,
  address: addressDefault,
}: {
  schoolName?: string;
  address?: string;
  phone?: string;
}) {
  const { toast } = useToast();
  const branding = useMakerBranding();

  const [design, setDesign] = useState<DesignId>(1);
  const [cardType, setCardType] = useState<CardType>("student");
  const [cardTitle, setCardTitle] = useState("");

  const [schoolName, setSchoolName] = useState(schoolNameDefault ?? "");
  const [address, setAddress] = useState(addressDefault ?? "");
  const [identityTouched, setIdentityTouched] = useState(Boolean(schoolNameDefault || addressDefault));

  const [name, setName] = useState("");
  const [role, setRole] = useState("");
  const [idNo, setIdNo] = useState("");
  const [dob, setDob] = useState("");
  const [blood, setBlood] = useState("");
  const [contact, setContact] = useState("");
  const [guardian, setGuardian] = useState("");
  const [address2, setAddress2] = useState("");
  const [validTill, setValidTill] = useState("2026-27");
  const [photo, setPhoto] = useState<string | null>(null);

  const [signName, setSignName] = useState("Principal");
  const [signImg, setSignImg] = useState<string | null>(null);

  const [themeParams, setThemeParams] = useState<MakerThemeParams>({});
  const [brandOverrides, setBrandOverrides] = useState<BrandOverrides>({});

  const [bulk, setBulk] = useState<BulkRow[]>([]);
  const [bulkMsg, setBulkMsg] = useState<string | null>(null);
  const [progress, setProgress] = useState<BulkProgress | null>(null);

  const cardRef = useRef<HTMLDivElement>(null);

  // Follow the resolved org identity until the admin edits the header fields.
  const effectiveSchoolName = identityTouched ? schoolName : branding.schoolName;
  const effectiveAddress = identityTouched ? address : branding.address;

  const theme = useMemo(
    () => resolveMakerTheme(themeParams, branding.primaryColor),
    [themeParams, branding.primaryColor],
  );
  const bg = theme.bg ?? CARD_BG[design];
  const css = useMemo(() => idCss(theme), [theme]);
  const themeVars = useMemo(() => makerThemeCssVars(theme), [theme]);

  const fieldOrder = useMemo(() => fieldOrderFrom(themeParams), [themeParams]);
  const visibility = (themeParams.visibility ?? {}) as Record<string, boolean>;

  const cardBranding: IdBranding = useMemo(
    () => ({
      logo: brandOverrides.logo?.url ?? branding.logo.url,
      whiteLogo: brandOverrides.whiteLogo?.url ?? branding.whiteLogo.url,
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

  const { capturePng, downloadPng, busy, setBusy } = useMakerExport(cardRef, { pixelRatio: 3 });

  const data: IdData = useMemo(
    () => ({
      design,
      cardType,
      cardTitle,
      schoolName: effectiveSchoolName,
      address: effectiveAddress,
      name,
      role,
      idNo,
      dob,
      blood,
      contact,
      guardian,
      address2,
      validTill,
      photo,
      signName,
      signImg,
      branding: cardBranding,
      fieldOrder,
      visibility,
    }),
    [
      design, cardType, cardTitle, effectiveSchoolName, effectiveAddress, name, role, idNo,
      dob, blood, contact, guardian, address2, validTill, photo, signName, signImg,
      cardBranding, fieldOrder, visibility,
    ],
  );

  /* --------------------- Canva-style canvas editing -------------------- */

  const elements = useMemo<EditableDef[]>(() => {
    const darkHeader = design === 1 || design === 4 || design === 5;
    const logoKey = darkHeader ? "whiteLogo" : "logo";
    return [
      { id: "canvas", label: "ID card", kind: "canvas", locked: true },
      {
        id: "logo",
        label: "Logo",
        kind: "image",
        image: { set: (url) => setBrandOverrides((p) => ({ ...p, [logoKey]: { ...(p[logoKey] ?? {}), url } })) },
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
          },
        },
      },
      {
        id: "address",
        label: "Address",
        kind: "text",
        text: {
          value: effectiveAddress,
          set: (v) => {
            setIdentityTouched(true);
            setSchoolName(effectiveSchoolName);
            setAddress(v);
          },
        },
      },
      { id: "typebar", label: "Card title", kind: "text", text: { value: cardTitle, set: setCardTitle } },
      { id: "photo", label: "Photo", kind: "image", image: { set: (url) => setPhoto(url) } },
      { id: "name", label: "Name", kind: "text", text: { value: name, set: setName } },
      { id: "rows", label: "Details", kind: "block" },
      { id: "valid", label: "Valid till", kind: "text" },
      { id: "sign", label: "Signature", kind: "block" },
      {
        id: "seal",
        label: "Seal",
        kind: "image",
        image: { set: (url) => setBrandOverrides((p) => ({ ...p, seal: { ...(p.seal ?? {}), url } })) },
      },
    ];
  }, [design, effectiveSchoolName, effectiveAddress, cardTitle, name]);

  const editor = useEditor(String(design), elements);

  const onThemeColor = useCallback(
    (key: ThemeColorKey, v: string) => setThemeParams((p) => ({ ...p, [key]: v })),
    [],
  );

  /* --------------------------- Save / projects ------------------------- */

  const project = useMakerProject("idcard", {
    deriveName: () => (name.trim() ? `${name.trim()} — ID card` : "Untitled ID card"),
    getSnapshot: () => ({
      design, cardType, cardTitle, schoolName, address, identityTouched,
      name, role, idNo, dob, blood, contact, guardian, address2, validTill,
      photo, signName, signImg, themeParams, brandOverrides, editor: editor.serialize(),
    }),
    applySnapshot: (s: any) => {
      setDesign(s.design ?? 1);
      setCardType(s.cardType ?? "student");
      setCardTitle(s.cardTitle ?? "");
      setSchoolName(s.schoolName ?? "");
      setAddress(s.address ?? "");
      setIdentityTouched(!!s.identityTouched);
      setName(s.name ?? "");
      setRole(s.role ?? "");
      setIdNo(s.idNo ?? "");
      setDob(s.dob ?? "");
      setBlood(s.blood ?? "");
      setContact(s.contact ?? "");
      setGuardian(s.guardian ?? "");
      setAddress2(s.address2 ?? "");
      setValidTill(s.validTill ?? "2026-27");
      setPhoto(s.photo ?? null);
      setSignName(s.signName ?? "Principal");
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

  const onPhoto = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (f) setPhoto(await fileToDataUrl(f));
  }, []);

  const onSign = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (f) setSignImg(await fileToDataUrl(f));
  }, []);

  const fillFromStudent = useCallback((s: StudentDTO) => {
    setCardType("student");
    setName(s.name);
    setRole(s.klass ? `Class ${s.klass}` : "");
    setIdNo(s.admissionNo);
    setDob(s.dob);
    setBlood(s.bloodGroup);
    setGuardian(s.fatherName || s.motherName);
    setContact(s.mobile);
    setAddress2(s.address);
    setPhoto(s.photoUrl);
  }, []);

  const fillFromSignatory = useCallback((s: StaffDTO) => {
    setSignName(s.designation || s.name);
    setSignImg(s.signature);
  }, []);

  /* --------------------- Field layout (show/hide/order) ------------------ */

  const setFieldVisible = useCallback(
    (key: FieldKey, visible: boolean) => {
      setThemeParams((p) => ({ ...p, visibility: { ...(p.visibility ?? {}), [key]: visible } }));
    },
    [],
  );

  const moveField = useCallback(
    (key: FieldKey, dir: -1 | 1) => {
      setThemeParams((p) => {
        const order = fieldOrderFrom(p);
        const i = order.indexOf(key);
        const j = i + dir;
        if (i < 0 || j < 0 || j >= order.length) return p;
        const next = [...order];
        [next[i], next[j]] = [next[j], next[i]];
        return { ...p, fieldOrder: next };
      });
    },
    [],
  );

  /* ------------------------------ Download ------------------------------- */

  const onDownload = useCallback(async () => {
    try {
      await downloadPng(`${brandSlug()}-id-${slugify(name)}.png`, bg);
    } catch (err) {
      console.error(err);
      toast({
        title: "Could not generate the card",
        description: "Please try again. If a logo was just changed, wait a moment for it to load.",
        variant: "destructive",
      });
    }
  }, [downloadPng, name, bg, toast]);

  /* ------------------------------- Bulk ---------------------------------- */
  const downloadTemplate = useCallback(() => {
    const student = [
      ["Name", "Class", "Admission No", "Date of Birth", "Blood Group", "Guardian", "Contact", "Address"],
      ["Aaron Thomas", "5 A", "ZGS-2026-101", "12-03-2015", "B+", "Mr. Thomas John", "98470 11111", "Kozhikode"],
      ["Fathima Rishana", "6 B", "ZGS-2026-118", "07-08-2014", "O+", "Mr. Abdul Rahman", "98470 22222", "Malappuram"],
      ["Mohammed Sinan", "4 A", "ZGS-2026-094", "21-11-2016", "A+", "Mr. Salim K", "98470 33333", "Wayanad"],
    ];
    const ws = XLSX.utils.aoa_to_sheet(student);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "ID Cards");
    XLSX.writeFile(wb, "id-cards-sample.xlsx");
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
      const nameKey = find(/^name|student|staff/);
      const roleKey = find(/^class|designation|std|division|sec|post|role/);
      const idKey = find(/admission|staff\s*id|id\s*no|^id|adm|reg/);
      const dobKey = find(/birth|dob/);
      const bloodKey = find(/blood/);
      const guardianKey = find(/guardian|parent|father|mother/);
      const contactKey = find(/contact|phone|mobile|number/);
      const addrKey = find(/address|place|town|city|residence/);

      const parsed: BulkRow[] = rows
        .map((r) => ({
          name: String(nameKey ? r[nameKey] : "").trim(),
          role: String(roleKey ? r[roleKey] : "").trim(),
          idNo: String(idKey ? r[idKey] : "").trim(),
          dob: String(dobKey ? r[dobKey] : "").trim(),
          blood: String(bloodKey ? r[bloodKey] : "").trim(),
          guardian: String(guardianKey ? r[guardianKey] : "").trim(),
          contact: String(contactKey ? r[contactKey] : "").trim(),
          address2: String(addrKey ? r[addrKey] : "").trim(),
        }))
        .filter((r) => r.name);

      if (!parsed.length) {
        setBulkMsg("Could not find a Name column with data.");
        return;
      }
      setBulk(parsed);
      setBulkMsg(`Loaded ${parsed.length} card(s). Pick one to preview, or download all as a ZIP.`);
    } catch (err) {
      console.error(err);
      setBulkMsg("Sorry, that file could not be read. Use the sample.");
    }
  }, []);

  const applyRow = useCallback((r: BulkRow) => {
    setName(r.name);
    setRole(r.role);
    setIdNo(r.idNo);
    setDob(r.dob);
    setBlood(r.blood);
    setGuardian(r.guardian);
    setContact(r.contact);
    setAddress2(r.address2);
    setPhoto(null);
  }, []);

  const downloadAll = useCallback(async () => {
    if (!bulk.length) return;
    setBusy(true);
    setProgress(null);
    try {
      await exportZip({
        items: bulk,
        zipName: `${brandSlug()}-id-cards.zip`,
        fileName: (r, i) => `${String(i + 1).padStart(2, "0")}-${slugify(r.name)}.png`,
        label: (r) => r.name,
        onProgress: setProgress,
        render: async (r) => {
          flushSync(() => applyRow(r));
          await nextPaint();
          return capturePng(bg);
        },
      });
      toast({ title: "Done", description: `${bulk.length} cards downloaded as a ZIP.` });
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
  }, [bulk, capturePng, bg, applyRow, setBusy, toast]);

  const inputCls = makerInputCls;

  return (
    <EditorShell
      title="ID Card Maker"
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
          {/* Type & design */}
          <MakerSection title="Card type & design">
            <div className="mt-4">
              <span className="mb-2 block text-sm font-medium text-ink/70">Card type</span>
              <div className="grid grid-cols-2 gap-2">
                {(["student", "staff"] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setCardType(t)}
                    className={`rounded-xl border px-3 py-2 text-[13px] font-semibold capitalize transition-all ${
                      cardType === t ? "border-brand bg-brand/[0.05] ring-1 ring-brand/25" : "border-black/10 bg-white hover:border-brand/30 hover:shadow-sm"
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>

            <label className="mt-4 block">
              <span className="mb-1 block text-sm font-medium text-ink/70">
                Card title <span className="text-ink/40">(optional — overrides the type bar)</span>
              </span>
              <input
                type="text"
                value={cardTitle}
                onChange={(e) => setCardTitle(e.target.value)}
                placeholder={cardType === "student" ? "STUDENT IDENTITY CARD" : "STAFF IDENTITY CARD"}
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
            maker="idcard"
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
          label: "Details",
          icon: FileText,
          content: (
        <>
          {/* Card fields (show/hide + order) */}
          <MakerSection title="Card fields" hint="Choose which rows appear on the card and their order.">
            <div className="mt-3 space-y-1">
              {fieldOrder
                .map((key) => FIELD_DEFS.find((f) => f.key === key)!)
                .filter((f) => !(f.studentOnly && cardType !== "student"))
                .map((f, idx, arr) => (
                  <div key={f.key} className="flex items-center gap-2 rounded-lg border border-black/10 px-3 py-1.5">
                    <input
                      type="checkbox"
                      checked={visibility[f.key] !== false}
                      onChange={(e) => setFieldVisible(f.key, e.target.checked)}
                      className="h-4 w-4 accent-brand"
                    />
                    <span className="flex-1 text-sm text-ink/80">{f.label(cardType)}</span>
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => moveField(f.key, -1)}
                      className="rounded px-1.5 py-0.5 text-xs text-ink/50 hover:bg-black/5 disabled:opacity-30"
                      aria-label="Move up"
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      disabled={idx === arr.length - 1}
                      onClick={() => moveField(f.key, 1)}
                      className="rounded px-1.5 py-0.5 text-xs text-ink/50 hover:bg-black/5 disabled:opacity-30"
                      aria-label="Move down"
                    >
                      ↓
                    </button>
                  </div>
                ))}
            </div>
            <p className="mt-2 text-[11px] text-ink/40">The field layout saves with your theme (“Save theme” above).</p>
          </MakerSection>

          {/* School */}
          <MakerSection title="School header">
            <label className="mt-4 block">
              <span className="mb-1 block text-sm font-medium text-ink/70">School name</span>
              <input
                type="text"
                value={effectiveSchoolName}
                onChange={(e) => {
                  setIdentityTouched(true);
                  setSchoolName(e.target.value);
                  setAddress(effectiveAddress);
                }}
                className={inputCls}
              />
            </label>
            <label className="mt-4 block">
              <span className="mb-1 block text-sm font-medium text-ink/70">
                Address line <span className="text-ink/40">(optional)</span>
              </span>
              <input
                type="text"
                value={effectiveAddress}
                onChange={(e) => {
                  setIdentityTouched(true);
                  setSchoolName(effectiveSchoolName);
                  setAddress(e.target.value);
                }}
                placeholder="City, District"
                className={inputCls}
              />
            </label>
          </MakerSection>

          {/* Holder */}
          <MakerSection title="Card holder">
            {cardType === "student" && (
              <div className="mt-4">
                <StudentPicker onPick={fillFromStudent} />
              </div>
            )}
            <label className="mt-4 block">
              <span className="mb-1 block text-sm font-medium text-ink/70">Full name</span>
              <input type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder="Full name" className={inputCls} />
            </label>
            <div className="mt-4 grid grid-cols-2 gap-3">
              <label className="block">
                <span className="mb-1 block text-sm font-medium text-ink/70">{cardType === "student" ? "Class" : "Designation"}</span>
                <input type="text" value={role} onChange={(e) => setRole(e.target.value)} placeholder={cardType === "student" ? "5 A" : "Teacher"} className={inputCls} />
              </label>
              <label className="block">
                <span className="mb-1 block text-sm font-medium text-ink/70">{cardType === "student" ? "Admission No" : "Staff ID"}</span>
                <input type="text" value={idNo} onChange={(e) => setIdNo(e.target.value)} placeholder="ZGS-2026-101" className={inputCls} />
              </label>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-3">
              <label className="block">
                <span className="mb-1 block text-sm font-medium text-ink/70">Date of Birth</span>
                <input type="text" value={dob} onChange={(e) => setDob(e.target.value)} placeholder="12-03-2015" className={inputCls} />
              </label>
              <label className="block">
                <span className="mb-1 block text-sm font-medium text-ink/70">Blood Group</span>
                <input type="text" value={blood} onChange={(e) => setBlood(e.target.value)} placeholder="B+" className={inputCls} />
              </label>
            </div>
            {cardType === "student" && (
              <label className="mt-4 block">
                <span className="mb-1 block text-sm font-medium text-ink/70">Guardian / Parent</span>
                <input type="text" value={guardian} onChange={(e) => setGuardian(e.target.value)} placeholder="Parent name" className={inputCls} />
              </label>
            )}
            <div className="mt-4 grid grid-cols-2 gap-3">
              <label className="block">
                <span className="mb-1 block text-sm font-medium text-ink/70">Contact</span>
                <input type="text" value={contact} onChange={(e) => setContact(e.target.value)} placeholder="98470 00000" className={inputCls} />
              </label>
              <label className="block">
                <span className="mb-1 block text-sm font-medium text-ink/70">Valid till</span>
                <input type="text" value={validTill} onChange={(e) => setValidTill(e.target.value)} placeholder="2026-27" className={inputCls} />
              </label>
            </div>
            <label className="mt-4 block">
              <span className="mb-1 block text-sm font-medium text-ink/70">
                Address <span className="text-ink/40">(optional)</span>
              </span>
              <input type="text" value={address2} onChange={(e) => setAddress2(e.target.value)} placeholder="Town / Village" className={inputCls} />
            </label>

            <div className="mt-4 flex items-center gap-3">
              <label className="cursor-pointer rounded-full bg-brand px-3 py-1.5 text-xs font-medium text-white transition hover:bg-brand-700">
                {photo ? "Change photo" : "Upload photo"}
                <input type="file" accept="image/*" onChange={onPhoto} className="hidden" />
              </label>
              {photo && (
                <>
                  <img src={photo} alt="" className="h-12 w-12 rounded object-cover ring-1 ring-black/10" />
                  <button type="button" onClick={() => setPhoto(null)} className="text-xs font-medium text-red-600 hover:underline">
                    Remove
                  </button>
                </>
              )}
            </div>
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

          {/* Signature */}
          <MakerSection title="Signatory">
            <div className="mt-4">
              <SignatoryPicker onPick={fillFromSignatory} />
            </div>
            <label className="mt-4 block">
              <span className="mb-1 block text-sm font-medium text-ink/70">Name / role under the line</span>
              <input type="text" value={signName} onChange={(e) => setSignName(e.target.value)} placeholder="Principal" className={inputCls} />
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
        {
          id: "bulk",
          label: "Bulk",
          icon: FileSpreadsheet,
          content: (
        <>
          {/* Bulk */}
          <MakerSection
            title="Bulk from Excel"
            hint="Upload a sheet with Name, Class, Admission No, DOB, Blood Group, Guardian, Contact, Address. All rows download together as one ZIP. Photos are added individually."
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
                      onClick={() => applyRow(r)}
                      className={`block w-full truncate rounded px-2 py-1 text-left text-xs transition hover:bg-brand/5 ${
                        r.name === name ? "bg-brand/10 font-semibold text-brand" : "text-ink/70"
                      }`}
                    >
                      {i + 1}. {r.name} {r.role ? `· ${r.role}` : ""} {r.idNo ? `· ${r.idNo}` : ""}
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
        ref={cardRef}
        width={W}
        height={H}
        css={css}
        themeVars={sizeVars}
        editor={editor}
        theme={theme}
        bgDefault={CARD_BG[design]}
        onThemeColor={onThemeColor}
      >
        <IdCard data={data} />
      </EditorCanvas>
    </EditorShell>
  );
}

/* -------------------------------- Styles -------------------------------- */

/** Design stylesheet, parameterized by the resolved theme (memoized per theme). */
function idCss(t: ResolvedMakerTheme): string {
  const BRAND = t.brand;
  const BRAND700 = t.brand700;
  const ACCENT = t.accent;
  const INK = t.ink;

  return `
.zid {
  position: relative;
  width: 640px;
  height: 1010px;
  box-sizing: border-box;
  font-family: var(--mk-body-font, var(--font-inter)), system-ui, sans-serif;
  color: ${INK};
  overflow: hidden;
}
.zid * { box-sizing: border-box; }

.idhead { position: relative; z-index: 2; display: flex; align-items: center; gap: 16px; }
.idlogo { height: var(--mk-logo-size, 60px); width: auto; object-fit: contain; }
.idhtext { line-height: 1.15; }
.idschool { font-family: var(--mk-heading-font, var(--font-cinzel)), serif; font-weight: 700; font-size: 24px; letter-spacing: 0.5px; }
.idaddr { font-size: 13px; opacity: 0.8; margin-top: 3px; }

.idtypebar {
  position: relative; z-index: 2; text-align: center; font-weight: 700;
  font-size: 16px; letter-spacing: 3px;
}

.idphoto {
  position: relative; z-index: 2; margin: 0 auto;
  width: 220px; height: 268px; border-radius: 10px; overflow: hidden;
  display: flex; align-items: center; justify-content: center;
  background: #f1ece6;
}
.idphoto img { width: 100%; height: 100%; object-fit: cover; }
.idphotoph { font-size: 18px; font-weight: 600; letter-spacing: 4px; color: #b6a99b; }

.idname {
  position: relative; z-index: 2; text-align: center; font-weight: 800;
  font-size: 30px; letter-spacing: 0.4px; color: ${BRAND};
}

.idrows { position: relative; z-index: 2; }
.idrow { display: flex; align-items: baseline; font-size: 18px; line-height: 1.9; }
.idlabel { width: 168px; flex: none; font-weight: 600; color: ${INK}99; }
.idcolon { width: 16px; flex: none; }
.idvalue { flex: 1; font-weight: 600; }

.idfoot { position: relative; z-index: 2; display: flex; align-items: flex-end; justify-content: space-between; }
.idvalid { font-size: 15px; font-weight: 600; color: ${BRAND}; }
.idsign { text-align: center; }
.idsignimg { height: 46px; object-fit: contain; display: block; margin: 0 auto -2px; }
.idsignline { width: 168px; border-top: 1.5px solid ${INK}; margin-bottom: 4px; }
.idsignrole { font-size: 14px; font-weight: 600; }

.idseal {
  position: absolute; z-index: 1; opacity: 0.06; pointer-events: none;
  left: 50%; top: 56%; transform: translate(-50%, -50%);
}
.idseal img { width: 320px; height: 320px; object-fit: contain; }

/* ---- Design 1: Classic Band ---- */
.zid1 { background: var(--mk-bg, #ffffff); padding: 0 40px 36px; }
.zid1 .frameA { position: absolute; inset: 10px; border: 2px solid ${ACCENT}; border-radius: 14px; z-index: 0; }
.zid1 .idhead {
  margin: 0 -40px; padding: 26px 40px 22px;
  background: linear-gradient(135deg, ${BRAND}, ${BRAND700});
  color: #fff; border-radius: 0;
}
.zid1 .idschool { color: #fff; }
.zid1 .idtypebar {
  margin: 0 -40px 26px; padding: 9px 0;
  background: ${ACCENT}; color: ${BRAND700};
}
.zid1 .idphoto { border: 4px solid ${BRAND}; box-shadow: 0 6px 18px ${BRAND}2e; }
.zid1 .idname { margin-top: 18px; }
.zid1 .idrows { margin-top: 18px; padding: 0 8px; }
.zid1 .idfoot { margin-top: 30px; padding: 0 8px; }

/* ---- Design 2: Gold Elegant ---- */
.zid2 { background: var(--mk-bg, #F6F1E7); padding: 0 44px 40px; }
.zid2 .frameA { position: absolute; inset: 16px; border: 2px solid ${BRAND}; border-radius: 6px; z-index: 0; }
.zid2 .frameA::after {
  content: ""; position: absolute; inset: 6px; border: 1px solid ${ACCENT}; border-radius: 3px;
}
.zid2 .idhead { justify-content: center; text-align: center; flex-direction: column; gap: 8px; margin-top: 40px; }
.zid2 .idlogo { height: calc(var(--mk-logo-size, 60px) * 1.1); }
.zid2 .idschool { color: ${BRAND}; }
.zid2 .idtypebar {
  margin: 16px auto 26px; padding: 7px 26px; width: max-content;
  border-top: 1.5px solid ${ACCENT}; border-bottom: 1.5px solid ${ACCENT}; color: ${BRAND};
}
.zid2 .idphoto { border: 3px solid ${ACCENT}; box-shadow: 0 0 0 1px ${BRAND}; }
.zid2 .idname { margin-top: 18px; }
.zid2 .idrows { margin-top: 18px; padding: 0 14px; }
.zid2 .idfoot { margin-top: 30px; padding: 0 14px; }

/* ---- Design 3: Modern Band ---- */
.zid3 { background: var(--mk-bg, #ffffff); padding: 0 40px 36px 76px; }
.zid3 .frameA { position: absolute; left: 0; top: 0; bottom: 0; width: 44px; background: linear-gradient(180deg, ${BRAND}, ${BRAND700}); z-index: 0; }
.zid3 .idhead { margin-top: 32px; }
.zid3 .idschool { color: ${BRAND}; }
.zid3 .idtypebar {
  margin: 18px 0 26px; padding: 8px 0; text-align: left;
  border-bottom: 3px solid ${BRAND}; color: ${BRAND}; letter-spacing: 2px;
}
.zid3 .idphoto { margin: 0; border: 3px solid ${BRAND}; border-radius: 8px; }
.zid3 .idname { text-align: left; margin-top: 18px; }
.zid3 .idrows { margin-top: 14px; }
.zid3 .idrow { font-size: 17px; }
.zid3 .idlabel { width: 150px; }
.zid3 .idfoot { margin-top: 30px; }

/* ---- Design 4: Split Panel ---- */
.zid4 { background: var(--mk-bg, #ffffff); padding: 0 40px 36px; }
.zid4 .frameA {
  position: absolute; left: 0; right: 0; top: 0; height: 380px; z-index: 0;
  background: linear-gradient(160deg, ${BRAND} 0%, ${BRAND700} 100%);
}
.zid4 .idhead { margin: 0 -40px; padding: 30px 40px 14px; color: #fff; justify-content: center; text-align: center; flex-direction: column; gap: 8px; }
.zid4 .idschool { color: #fff; }
.zid4 .idaddr { color: #ffffffcc; }
.zid4 .idtypebar { color: ${ACCENT}; letter-spacing: 4px; margin-bottom: 22px; }
.zid4 .idphoto { border: 5px solid #ffffff; box-shadow: 0 10px 26px rgba(0,0,0,0.22); border-radius: 14px; }
.zid4 .idname { margin-top: 22px; }
.zid4 .idrows { margin-top: 16px; padding: 0 10px; }
.zid4 .idfoot { margin-top: 28px; padding: 0 10px; }

/* ---- Design 5: Wave Header ---- */
.zid5 { background: var(--mk-bg, #ffffff); padding: 0 40px 36px; }
.zid5 .frameA { display: none; }
.zid5 .wave { position: absolute; top: 150px; left: 0; width: 100%; height: 60px; z-index: 0; }
.zid5::before { content: none; }
.zid5 .idhead {
  margin: 0 -40px; padding: 28px 40px 30px;
  background: ${BRAND}; color: #fff;
}
.zid5 .idschool { color: #fff; }
.zid5 .idaddr { color: #ffffffcc; }
.zid5 .idtypebar { margin: 34px 0 22px; color: ${BRAND}; letter-spacing: 4px; }
.zid5 .idphoto { border: 4px solid ${ACCENT}; border-radius: 50%; width: 240px; height: 240px; }
.zid5 .idname { margin-top: 20px; }
.zid5 .idrows { margin-top: 16px; padding: 0 10px; }
.zid5 .idfoot { margin-top: 30px; padding: 0 10px; }

/* ---- Design 6: Minimal Outline ---- */
.zid6 { background: var(--mk-bg, #ffffff); padding: 0 44px 40px; }
.zid6 .frameA { position: absolute; inset: 14px; border: 1.5px solid ${INK}26; border-radius: 18px; z-index: 0; }
.zid6 .idhead { justify-content: center; text-align: center; flex-direction: column; gap: 8px; margin-top: 44px; }
.zid6 .idschool { color: ${INK}; letter-spacing: 1px; }
.zid6 .idtypebar {
  margin: 14px auto 28px; width: max-content; padding: 5px 18px;
  border-radius: 999px; border: 1px solid ${BRAND}55; color: ${BRAND};
  font-size: 13px; letter-spacing: 4px;
}
.zid6 .idphoto { border: 1.5px solid ${INK}26; border-radius: 16px; }
.zid6 .idname { margin-top: 20px; color: ${INK}; }
.zid6 .idrows { margin-top: 18px; padding: 0 12px; }
.zid6 .idlabel { color: ${INK}80; font-weight: 500; }
.zid6 .idfoot { margin-top: 30px; padding: 0 12px; }
.zid6 .idvalid { color: ${INK}99; }

/* ---- Design 7: Corner Badge ---- */
.zid7 { background: var(--mk-bg, #ffffff); padding: 0 40px 36px; }
.zid7 .frameA { position: absolute; inset: 12px; border: 2px solid ${BRAND}; border-radius: 10px; z-index: 0; }
.zid7 .cbadge { position: absolute; width: 210px; height: 210px; z-index: 0; }
.zid7 .cbadge.tlb {
  top: 0; left: 0;
  background: linear-gradient(135deg, ${BRAND} 48%, ${ACCENT} 48% 56%, transparent 56%);
}
.zid7 .cbadge.brb {
  bottom: 0; right: 0;
  background: linear-gradient(315deg, ${BRAND} 48%, ${ACCENT} 48% 56%, transparent 56%);
}
.zid7 .idhead { justify-content: center; text-align: center; flex-direction: column; gap: 8px; margin-top: 42px; }
.zid7 .idschool { color: ${BRAND}; }
.zid7 .idtypebar { margin: 14px 0 24px; color: ${BRAND700}; letter-spacing: 4px; }
.zid7 .idphoto { border: 4px solid ${BRAND}; border-radius: 12px; box-shadow: 6px 6px 0 ${ACCENT}; }
.zid7 .idname { margin-top: 22px; }
.zid7 .idrows { margin-top: 16px; padding: 0 14px; }
.zid7 .idfoot { margin-top: 30px; padding: 0 14px; }
`;
}
