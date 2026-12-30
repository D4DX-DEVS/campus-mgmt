"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { addImageToGalleryAction, uploadMakerImage } from "@/lib/actions";
import { brandSlug } from "@/lib/makerBranding";
import { useMakerBranding } from "@/hooks/useBrandAssets";
import { useToast } from "@/hooks/use-toast";
import { useNoticeTemplates, useSaveNoticeTemplate, useDeleteNoticeTemplate } from "@/hooks/useNoticeTemplates";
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
 * School "Notice Board" maker (admin only).
 * Compose a portrait announcement (Malayalam + English) with a title, date and
 * point-wise body. Pick one of several designs, optionally start from a ready
 * template, then download a high-res PNG or publish straight to the gallery.
 */

type DesignId = 1 | 2 | 3 | 4;

const DESIGNS: { id: DesignId; name: string; hint: string }[] = [
  { id: 1, name: "Royal Maroon", hint: "Maroon header + cream body" },
  { id: 2, name: "Ivory Elegant", hint: "Framed cream, gold accents" },
  { id: 3, name: "Modern Accent", hint: "White, maroon side bar" },
  { id: 4, name: "Formal Letter", hint: "Official letterhead style" },
];

const NOTICE_BG: Record<DesignId, string> = {
  1: "#F4EEE3",
  2: "#F4EEE3",
  3: "#FFFFFF",
  4: "#FFFFFF",
};

/* ----------------------------- Templates ------------------------------ */

type Template = { id: string; name: string; title: string; date: string; body: string };

const BUILTIN_TEMPLATES: Template[] = [
  {
    id: "b1",
    name: "Parent-Teacher Meeting / രക്ഷിതാക്കളുടെ യോഗം",
    title: "രക്ഷിതാക്ക-അധ്യാപക യോഗം",
    date: "2026 ജൂൺ 21, ശനിയാഴ്ച · രാവിലെ 10:00",
    body:
      "- എല്ലാ രക്ഷിതാക്കളും നിർബന്ധമായും പങ്കെടുക്കണം.\n" +
      "- വിദ്യാർത്ഥികളുടെ പഠന പുരോഗതി ചർച്ച ചെയ്യും.\n" +
      "- സ്ഥലം: സ്കൂൾ ഓഡിറ്റോറിയം.\n" +
      "- കൃത്യസമയത്ത് എത്തിച്ചേരുവാൻ അഭ്യർത്ഥിക്കുന്നു.",
  },
  {
    id: "b2",
    name: "Holiday Notice / അവധി അറിയിപ്പ്",
    title: "അവധി അറിയിപ്പ്",
    date: "2026 ജൂൺ 25, വ്യാഴാഴ്ച",
    body:
      "- പ്രത്യേക കാരണത്താൽ സ്കൂളിന് അവധി ആയിരിക്കും.\n" +
      "- അവധി ദിവസം: _____.\n" +
      "- പതിവ് ക്ലാസുകൾ അടുത്ത പ്രവൃത്തി ദിവസം പുനരാരംഭിക്കും.",
  },
  {
    id: "b3",
    name: "Exam Schedule / പരീക്ഷാ ടൈംടേബിൾ",
    title: "ഒന്നാം ടേം പരീക്ഷ",
    date: "ആരംഭം: 2026 ജൂലൈ 10",
    body:
      "- എല്ലാ വിദ്യാർത്ഥികളും ഹാൾ ടിക്കറ്റ് കൊണ്ടുവരണം.\n" +
      "- പരീക്ഷ രാവിലെ 9:30 ന് ആരംഭിക്കും.\n" +
      "- സിലബസ് വിശദാംശങ്ങൾ ക്ലാസ് ടീച്ചറിൽ നിന്ന് അറിയുക.\n" +
      "- യൂണിഫോമിൽ കൃത്യസമയത്ത് എത്തുക.",
  },
  {
    id: "b4",
    name: "Admission Open / പ്രവേശനം ആരംഭിച്ചു",
    title: "പ്രവേശനം ആരംഭിച്ചു — 2026-27",
    date: "അവസാന തീയതി: _____",
    body:
      "- LKG മുതൽ ഹയർ സെക്കൻഡറി വരെ പ്രവേശനം.\n" +
      "- അപേക്ഷാ ഫോറം സ്കൂൾ ഓഫീസിൽ ലഭ്യമാണ്.\n" +
      "- പരിമിതമായ സീറ്റുകൾ മാത്രം.\n" +
      "- കൂടുതൽ വിവരങ്ങൾക്ക്: _____.",
  },
  {
    id: "b5",
    name: "School Reopening / സ്കൂൾ പുനരാരംഭം",
    title: "സ്കൂൾ പുനരാരംഭിക്കുന്നു",
    date: "2026 ജൂൺ 1, തിങ്കളാഴ്ച",
    body:
      "- അവധിക്ക് ശേഷം സ്കൂൾ പുനരാരംഭിക്കുന്നു.\n" +
      "- എല്ലാ വിദ്യാർത്ഥികളും യൂണിഫോമിൽ എത്തണം.\n" +
      "- പുസ്തകങ്ങളും ഡയറിയും കൊണ്ടുവരിക.",
  },
  {
    id: "b6",
    name: "Annual Day / വാർഷിക ദിനാഘോഷം",
    title: "വാർഷിക ദിനാഘോഷം",
    date: "2026 ഡിസംബർ 20, ശനിയാഴ്ച · വൈകീട്ട് 5:00",
    body:
      "- സാംസ്കാരിക പരിപാടികളും സമ്മാനദാനവും.\n" +
      "- രക്ഷിതാക്കളെ സ്നേഹപൂർവ്വം ക്ഷണിക്കുന്നു.\n" +
      "- സ്ഥലം: സ്കൂൾ ഗ്രൗണ്ട്.",
  },
  {
    id: "b7",
    name: "Fee Reminder / ഫീസ് അറിയിപ്പ്",
    title: "ഫീസ് അടയ്ക്കാനുള്ള അറിയിപ്പ്",
    date: "അവസാന തീയതി: _____",
    body:
      "- ഈ മാസത്തെ ഫീസ് അടയ്ക്കാനുണ്ട്.\n" +
      "- ഓഫീസ് സമയം: രാവിലെ 9 മുതൽ വൈകീട്ട് 4 വരെ.\n" +
      "- സമയത്ത് ഫീസ് അടച്ച് സഹകരിക്കുക.",
  },
  {
    id: "b8",
    name: "General Announcement / പൊതു അറിയിപ്പ്",
    title: "അറിയിപ്പ്",
    date: "",
    body: "- _____\n- _____\n- _____",
  },
];

/** Legacy per-browser storage key — kept read-only for the one-time fallback. */
const CUSTOM_KEY = "zenithia-notice-templates-v1";

/* ------------------------------ Body parse ----------------------------- */

type Block =
  | { type: "para"; text: string }
  | { type: "bullet"; text: string }
  | { type: "number"; text: string; n: number }
  | { type: "space" };

function parseBody(text: string): Block[] {
  const blocks: Block[] = [];
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (!line) {
      blocks.push({ type: "space" });
      continue;
    }
    const num = line.match(/^(\d+)[.)]\s+(.*)$/);
    if (/^[-•*]\s+/.test(line)) {
      blocks.push({ type: "bullet", text: line.replace(/^[-•*]\s+/, "") });
    } else if (num) {
      blocks.push({ type: "number", text: num[2], n: Number(num[1]) });
    } else {
      blocks.push({ type: "para", text: line });
    }
  }
  return blocks;
}

function NoticeBody({ body }: { body: string }) {
  const blocks = parseBody(body);
  if (!body.trim()) {
    return (
      <div className="nbody" data-edit="body">
        <div className="nli">
          <span className="ndot" />
          <span className="ntx ghost">ഇവിടെ അറിയിപ്പിന്റെ വിശദാംശങ്ങൾ വരും.</span>
        </div>
        <div className="nli">
          <span className="ndot" />
          <span className="ntx ghost">Each line becomes a point.</span>
        </div>
      </div>
    );
  }
  return (
    <div className="nbody" data-edit="body">
      {blocks.map((b, i) => {
        if (b.type === "space") return <div key={i} className="nsp" />;
        if (b.type === "para")
          return (
            <p key={i} className="npara">
              {b.text}
            </p>
          );
        if (b.type === "number")
          return (
            <div key={i} className="nli">
              <span className="nnum">{b.n}.</span>
              <span className="ntx">{b.text}</span>
            </div>
          );
        return (
          <div key={i} className="nli">
            <span className="ndot" />
            <span className="ntx">{b.text}</span>
          </div>
        );
      })}
    </div>
  );
}

/* ------------------------------- Designs ------------------------------- */

type NoticeBranding = {
  whiteLogo?: string;
  logo?: string;
  schoolName: string;
  tagline: string;
  website: string;
};

type DesignProps = { title: string; date: string; body: string; footer: string; branding: NoticeBranding };

function Design1({ title, date, body, footer, branding }: DesignProps) {
  return (
    <>
      <div className="head">
        {branding.whiteLogo && <img src={branding.whiteLogo} alt={branding.schoolName} data-edit="logo" />}
        <div className="dom">{branding.website}</div>
      </div>
      <div className="body">
        <div className="kick" data-edit="kick">അറിയിപ്പ് · NOTICE</div>
        {title ? <div className="ntitle" data-edit="title">{title}</div> : null}
        {date ? <div className="ndate" data-edit="date">{date}</div> : null}
        <NoticeBody body={body} />
      </div>
      <div className="foot">
        <span className="sig" data-edit="footer">{footer}</span>
      </div>
    </>
  );
}

function Design2({ title, date, body, footer, branding }: DesignProps) {
  return (
    <>
      <div className="border1" />
      <div className="border2" />
      <div className="inner">
        <div className="logo">
          {branding.logo && <img src={branding.logo} alt={branding.schoolName} data-edit="logo" />}
        </div>
        <div className="kick" data-edit="kick">അറിയിപ്പ് · NOTICE</div>
        {title ? <div className="ntitle" data-edit="title">{title}</div> : null}
        <div className="divide" />
        {date ? <div className="ndate" data-edit="date">{date}</div> : null}
        <NoticeBody body={body} />
        <div className="foot">
          {footer ? <div className="sig" data-edit="footer">{footer}</div> : null}
          <div className="web">{branding.website}</div>
        </div>
      </div>
    </>
  );
}

function Design3({ title, date, body, footer, branding }: DesignProps) {
  return (
    <>
      <div className="sidebar" />
      <div className="inner">
        <div className="top">
          {branding.logo && <img src={branding.logo} alt={branding.schoolName} data-edit="logo" />}
          <div className="dom">{branding.website}</div>
        </div>
        <div className="kick" data-edit="kick">അറിയിപ്പ് · NOTICE</div>
        {title ? <div className="ntitle" data-edit="title">{title}</div> : null}
        {date ? <div className="ndate" data-edit="date">{date}</div> : null}
        <NoticeBody body={body} />
        <div className="foot">
          {footer ? <div className="sig" data-edit="footer">{footer}</div> : null}
        </div>
      </div>
    </>
  );
}

function Design4({ title, date, body, footer, branding }: DesignProps) {
  return (
    <div className="inner">
      <div className="lhead">
        {branding.logo && <img src={branding.logo} alt={branding.schoolName} data-edit="logo" />}
        <div className="meta">
          <div className="dom">{branding.website}</div>
          <div className="addr">{branding.tagline}</div>
        </div>
      </div>
      <div className="noticehd" data-edit="kick">
        <span>അറിയിപ്പ് · NOTICE</span>
      </div>
      {date ? <div className="ndate" data-edit="date">തീയതി / Date: {date}</div> : null}
      {title ? <div className="ntitle" data-edit="title">{title}</div> : null}
      <NoticeBody body={body} />
      <div className="foot">
        {footer ? <span className="sig" data-edit="footer">{footer}</span> : null}
      </div>
    </div>
  );
}

/* ------------------------------ Component ------------------------------ */

function slugify(s: string) {
  return (
    s
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 50) || "notice"
  );
}

const W = 800;
const H = 1120;

export default function NoticeBoardMaker() {
  const { toast } = useToast();
  const branding = useMakerBranding();

  const [design, setDesign] = useState<DesignId>(1);
  const [title, setTitle] = useState("");
  const [date, setDate] = useState("");
  const [body, setBody] = useState("");
  const [footer, setFooter] = useState("— Principal");

  const [themeParams, setThemeParams] = useState<MakerThemeParams>({});
  const [brandOverrides, setBrandOverrides] = useState<BrandOverrides>({});

  // One-time fallback: templates saved locally before the backend migration.
  // Read-only — never auto-uploaded, so nothing already saved is lost.
  const [legacyTemplates, setLegacyTemplates] = useState<Template[]>([]);
  const [selected, setSelected] = useState("");

  const [saving, setSaving] = useState(false);

  const { data: savedTemplates = [] } = useNoticeTemplates();
  const saveTemplateMutation = useSaveNoticeTemplate();
  const deleteTemplateMutation = useDeleteNoticeTemplate();

  const noticeRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(CUSTOM_KEY);
      if (raw) setLegacyTemplates(JSON.parse(raw));
    } catch {
      /* ignore */
    }
  }, []);

  const theme = useMemo(
    () => resolveMakerTheme(themeParams, branding.primaryColor),
    [themeParams, branding.primaryColor],
  );
  const bg = theme.bg ?? NOTICE_BG[design];
  const css = useMemo(() => noticeCss(theme), [theme]);
  const themeVars = useMemo(() => makerThemeCssVars(theme), [theme]);

  const noticeBranding: NoticeBranding = useMemo(
    () => ({
      whiteLogo: brandOverrides.whiteLogo?.url ?? branding.whiteLogo.url,
      logo: brandOverrides.logo?.url ?? branding.logo.url,
      schoolName: branding.schoolName,
      tagline: branding.tagline,
      website: branding.website,
    }),
    [branding, brandOverrides],
  );

  const sizeVars = useMemo(() => {
    const v: Record<string, string> = { ...themeVars };
    const logoH = brandOverrides.logo?.height ?? branding.logo.height;
    if (logoH) v["--mk-logo-size"] = `${logoH}px`;
    return v;
  }, [themeVars, branding, brandOverrides]);

  const { capturePng, captureBlob, downloadPng, busy } = useMakerExport(noticeRef, { pixelRatio: 3 });

  const applyTemplate = useCallback(
    (value: string) => {
      setSelected(value);
      if (!value) return;
      const sep = value.indexOf(":");
      const kind = value.slice(0, sep);
      const id = value.slice(sep + 1);
      if (kind === "b") {
        const t = BUILTIN_TEMPLATES.find((x) => x.id === id);
        if (t) {
          setTitle(t.title);
          setDate(t.date);
          setBody(t.body);
        }
      } else if (kind === "s") {
        const t = savedTemplates.find((x) => x._id === id);
        if (t) {
          setTitle(t.title);
          setBody(t.body);
        }
      } else if (kind === "l") {
        const t = legacyTemplates.find((x) => x.id === id);
        if (t) {
          setTitle(t.title);
          setDate(t.date);
          setBody(t.body);
        }
      }
    },
    [savedTemplates, legacyTemplates],
  );

  const saveTemplate = useCallback(async () => {
    const name = window.prompt("Template name (ടെംപ്ലേറ്റിന്റെ പേര്):", title || "My notice");
    if (!name) return;
    try {
      const t = await saveTemplateMutation.mutateAsync({ name: name.trim(), title, body });
      setSelected(`s:${t._id}`);
      toast({ title: "Template saved", description: `“${name.trim()}” is now available to your whole organization.` });
    } catch (err: any) {
      toast({
        title: "Could not save template",
        description: err?.response?.data?.message || "Please try again.",
        variant: "destructive",
      });
    }
  }, [title, body, saveTemplateMutation, toast]);

  const deleteTemplate = useCallback(async () => {
    if (!selected.startsWith("s:")) return;
    const id = selected.slice(2);
    try {
      await deleteTemplateMutation.mutateAsync(id);
      setSelected("");
      toast({ title: "Template deleted" });
    } catch {
      toast({ title: "Could not delete template", variant: "destructive" });
    }
  }, [selected, deleteTemplateMutation, toast]);

  const onDownload = useCallback(async () => {
    try {
      await downloadPng(`${brandSlug()}-notice-d${design}-${slugify(title)}.png`, bg);
    } catch (err) {
      console.error(err);
      toast({
        title: "Could not generate the notice",
        description: "Please try again. If a logo was just changed, wait a moment for it to load.",
        variant: "destructive",
      });
    }
  }, [downloadPng, design, title, bg, toast]);

  const onAddToGallery = useCallback(async () => {
    setSaving(true);
    try {
      const blob = await captureBlob(bg);
      if (!blob) throw new Error("Could not render the notice.");
      const fileName = `notice-d${design}-${slugify(title)}.png`;
      const url = await uploadMakerImage(blob, fileName);
      const res = await addImageToGalleryAction(url, title.trim() || "Notice", "Notices");
      if (!res.ok) throw new Error(res.error || "Could not add to gallery.");
      toast({ title: "Added to Gallery", description: "Manage it from the Gallery page." });
    } catch (err) {
      console.error(err);
      toast({
        title: "Could not add to gallery",
        description: err instanceof Error ? err.message : "Please try again.",
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  }, [captureBlob, bg, design, title, toast]);

  const props: DesignProps = { title, date, body, footer, branding: noticeBranding };

  /* --------------------- Canva-style canvas editing -------------------- */

  const elements = useMemo<EditableDef[]>(() => {
    const logoKey = design === 1 ? "whiteLogo" : "logo";
    return [
      { id: "canvas", label: "Notice", kind: "canvas", locked: true },
      {
        id: "logo",
        label: "Logo",
        kind: "image",
        image: { set: (url) => setBrandOverrides((p) => ({ ...p, [logoKey]: { ...(p[logoKey] ?? {}), url } })) },
      },
      { id: "kick", label: "Notice label", kind: "text" },
      { id: "title", label: "Title", kind: "text", text: { value: title, set: setTitle } },
      { id: "date", label: "Date", kind: "text" },
      { id: "body", label: "Notice body", kind: "text", text: { value: body, set: setBody, multiline: true } },
      { id: "footer", label: "Signature line", kind: "text", text: { value: footer, set: setFooter } },
    ];
  }, [design, title, body, footer]);

  const editor = useEditor(String(design), elements);

  const onThemeColor = useCallback(
    (key: ThemeColorKey, v: string) => setThemeParams((p) => ({ ...p, [key]: v })),
    [],
  );

  /* --------------------------- Save / projects ------------------------- */

  const project = useMakerProject("notice", {
    deriveName: () => (title.trim() ? title.trim().slice(0, 80) : "Untitled notice"),
    getSnapshot: () => ({
      design, title, date, body, footer, themeParams, brandOverrides, editor: editor.serialize(),
    }),
    applySnapshot: (s: any) => {
      setDesign(s.design ?? 1);
      setTitle(s.title ?? "");
      setDate(s.date ?? "");
      setBody(s.body ?? "");
      setFooter(s.footer ?? "— Principal");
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
      title="Notice Board"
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
          <MakerSection title="Notice details" hint="Pick a design, optionally start from a template, then type the notice in Malayalam or English.">
            <div className="mt-4">
              <span className="mb-2 block text-sm font-medium text-ink/70">Start from a template</span>
              <select
                value={selected}
                onChange={(e) => applyTemplate(e.target.value)}
                className={makerInputCls}
              >
                <option value="">— Blank notice —</option>
                <optgroup label="Common school notices">
                  {BUILTIN_TEMPLATES.map((t) => (
                    <option key={t.id} value={`b:${t.id}`}>
                      {t.name}
                    </option>
                  ))}
                </optgroup>
                {savedTemplates.length > 0 && (
                  <optgroup label="My templates">
                    {savedTemplates.map((t) => (
                      <option key={t._id} value={`s:${t._id}`}>
                        {t.name}
                      </option>
                    ))}
                  </optgroup>
                )}
                {legacyTemplates.length > 0 && (
                  <optgroup label="On this device">
                    {legacyTemplates.map((t) => (
                      <option key={t.id} value={`l:${t.id}`}>
                        {t.name}
                      </option>
                    ))}
                  </optgroup>
                )}
              </select>
              <div className="mt-2 flex gap-2">
                <button
                  type="button"
                  onClick={saveTemplate}
                  disabled={saveTemplateMutation.isPending}
                  className="rounded-full border border-brand/40 px-3 py-1.5 text-xs font-medium text-brand transition hover:bg-brand/5 disabled:opacity-60"
                >
                  Save current as template
                </button>
                {selected.startsWith("s:") && (
                  <button
                    type="button"
                    onClick={deleteTemplate}
                    className="rounded-full border border-red-300 px-3 py-1.5 text-xs font-medium text-red-600 transition hover:bg-red-50"
                  >
                    Delete template
                  </button>
                )}
              </div>
            </div>

            <div className="mt-5">
              <span className="mb-2 block text-sm font-medium text-ink/70">Design</span>
              <DesignPicker options={DESIGNS} value={design} onChange={(id) => setDesign(id as DesignId)} />
            </div>
          </MakerSection>

          {/* Theme */}
          <ThemeControls
            maker="notice"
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
          {/* Content */}
          <MakerSection title="Content">
            <label className="mt-4 block">
              <span className="mb-1 block text-sm font-medium text-ink/70">
                Title <span className="text-ink/40">(optional)</span>
              </span>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. രക്ഷിതാക്ക-അധ്യാപക യോഗം"
                className={makerInputCls}
              />
            </label>

            <label className="mt-4 block">
              <span className="mb-1 block text-sm font-medium text-ink/70">
                Date <span className="text-ink/40">(optional)</span>
              </span>
              <input
                type="text"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                placeholder="e.g. 2026 ജൂൺ 21, ശനിയാഴ്ച · 10:00 AM"
                className={makerInputCls}
              />
            </label>

            <label className="mt-4 block">
              <span className="mb-1 block text-sm font-medium text-ink/70">Notice content</span>
              <textarea
                value={body}
                onChange={(e) => setBody(e.target.value)}
                rows={8}
                placeholder={"ഓരോ വരിയും ഒരു പോയിന്റാകും.\n- ആദ്യത്തെ പോയിന്റ്\n- രണ്ടാമത്തെ പോയിന്റ്"}
                className={`${makerInputCls} leading-relaxed`}
              />
              <p className="mt-1 text-xs text-ink/45">
                ഓരോ വരിയും ഒരു പോയിന്റായി വരും. ബുള്ളറ്റിന് വരി{" "}
                <code className="rounded bg-black/5 px-1">- </code> കൊണ്ടോ, നമ്പറിന്{" "}
                <code className="rounded bg-black/5 px-1">1. </code> കൊണ്ടോ തുടങ്ങുക.
              </p>
            </label>

            <label className="mt-4 block">
              <span className="mb-1 block text-sm font-medium text-ink/70">
                Signature / Footer <span className="text-ink/40">(optional)</span>
              </span>
              <input
                type="text"
                value={footer}
                onChange={(e) => setFooter(e.target.value)}
                placeholder="e.g. — Principal"
                className={makerInputCls}
              />
            </label>

            <button
              type="button"
              onClick={onAddToGallery}
              disabled={saving || busy}
              className="mt-4 w-full rounded-full border border-brand px-5 py-3 text-sm font-semibold text-brand transition hover:bg-brand/5 disabled:opacity-60"
            >
              {saving ? "Adding to Gallery…" : "Add to Gallery"}
            </button>
            <p className="mt-2 text-center text-xs text-ink/45">
              “Add to Gallery” generates the notice and publishes it to the public gallery automatically.
            </p>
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
          {/* Logos */}
          <BrandAssetPanel overrides={brandOverrides} onOverridesChange={setBrandOverrides} kinds={["logo", "whiteLogo"]} />
        </>
          ),
        },
      ]}
    >
      <EditorCanvas
        ref={noticeRef}
        width={W}
        height={H}
        css={css}
        themeVars={sizeVars}
        editor={editor}
        theme={theme}
        bgDefault={NOTICE_BG[design]}
        onThemeColor={onThemeColor}
      >
        <div className={`znotice nd${design}`} data-edit="canvas">
          {design === 1 && <Design1 {...props} />}
          {design === 2 && <Design2 {...props} />}
          {design === 3 && <Design3 {...props} />}
          {design === 4 && <Design4 {...props} />}
        </div>
      </EditorCanvas>
    </EditorShell>
  );
}

/* -------------------------------- Styles -------------------------------- */

/** Design stylesheet, parameterized by the resolved theme (memoized per theme). */
function noticeCss(t: ResolvedMakerTheme): string {
  const BRAND = t.brand;
  const BRAND700 = t.brand700;
  const ACCENT = t.accent;
  const INK = t.ink;

  return `
.znotice, .znotice *{ margin:0; padding:0; box-sizing:border-box; }
.znotice{
  --maroon:${BRAND}; --maroon-deep:${BRAND700}; --maroon-glow:#9c3550;
  --gold:${ACCENT}; --gold-deep:#B9924E; --gold-lite:#FBEFD2;
  --ink:${INK}; --white:#F7F5F2; --cream:#F4EEE3;
  width:800px; height:1120px; position:relative; overflow:hidden;
  font-family:var(--font-noto-sans-ml),'Noto Sans Malayalam',var(--mk-body-font, var(--font-inter)),'Inter',sans-serif;
  color:var(--ink);
}
.znotice img{ display:block; }

/* shared body */
.znotice .nbody{ display:flex; flex-direction:column; gap:14px; flex:1; overflow:hidden; }
.znotice .npara{ font-size:24px; line-height:1.5; }
.znotice .nli{ display:flex; gap:14px; align-items:flex-start; }
.znotice .ndot{ width:11px; height:11px; border-radius:50%; margin-top:9px; flex:0 0 auto; background:var(--maroon); }
.znotice .nnum{ font-weight:700; color:var(--maroon); min-width:30px; font-size:24px; line-height:1.5; }
.znotice .ntx{ font-size:24px; line-height:1.5; flex:1; }
.znotice .nsp{ height:8px; }
.znotice .ghost{ opacity:.4; }
/* Long titles wrap to at most two lines and never overflow. */
.znotice .ntitle{
  overflow-wrap:anywhere; word-break:break-word; hyphens:auto;
  display:-webkit-box; -webkit-box-orient:vertical; -webkit-line-clamp:2; overflow:hidden;
}

/* ===== Design 1 — Royal Maroon ===== */
.nd1{ background: var(--mk-bg, var(--cream)); }
.nd1 .head{ position:absolute; top:0; left:0; right:0; height:200px;
  background:linear-gradient(135deg,var(--maroon),var(--maroon-deep));
  display:flex; flex-direction:column; align-items:center; justify-content:center; gap:12px; }
.nd1 .head img{ height:var(--mk-logo-size, 76px); }
.nd1 .head .dom{ font-family:var(--mk-body-font, var(--font-inter)),'Inter',sans-serif; font-size:16px; letter-spacing:.14em; color:var(--gold); font-weight:600; }
.nd1 .head::after{ content:''; position:absolute; left:0; right:0; bottom:0; height:5px;
  background:linear-gradient(90deg,var(--gold-deep),var(--gold-lite),var(--gold-deep)); }
.nd1 .body{ position:absolute; top:200px; left:0; right:0; bottom:58px; padding:40px 60px; display:flex; flex-direction:column; }
.nd1 .kick{ text-align:center; font-size:15px; letter-spacing:.34em; color:var(--gold-deep); text-transform:uppercase; font-weight:600; }
.nd1 .ntitle{ margin-top:14px; text-align:center; font-family:var(--font-noto-serif-ml),'Noto Serif Malayalam',serif; font-weight:700; font-size:40px; line-height:1.18; color:var(--maroon); }
.nd1 .ndate{ margin:18px auto 0; background:var(--maroon); color:var(--gold-lite); font-size:18px; padding:9px 24px; border-radius:999px; font-weight:600; }
.nd1 .nbody{ margin-top:30px; }
.nd1 .foot{ position:absolute; left:0; right:0; bottom:0; height:58px; background:var(--maroon-deep); color:var(--gold-lite);
  display:flex; align-items:center; justify-content:center; padding:0 44px; font-size:16px; letter-spacing:.03em; }

/* ===== Design 2 — Ivory Elegant ===== */
.nd2{ background: var(--mk-bg, var(--cream)); }
.nd2 .border1{ position:absolute; inset:24px; border:3px solid var(--maroon); }
.nd2 .border2{ position:absolute; inset:32px; border:1px solid var(--gold-deep); }
.nd2 .inner{ position:absolute; inset:60px; display:flex; flex-direction:column; align-items:stretch; }
.nd2 .logo{ text-align:center; }
.nd2 .logo img{ height:var(--mk-logo-size, 80px); margin:0 auto; }
.nd2 .kick{ margin-top:20px; text-align:center; font-size:14px; letter-spacing:.4em; color:var(--gold-deep); text-transform:uppercase; font-weight:600; }
.nd2 .ntitle{ margin-top:10px; text-align:center; font-family:var(--font-noto-serif-ml),'Noto Serif Malayalam',serif; font-weight:700; font-size:38px; color:var(--maroon); line-height:1.2; }
.nd2 .divide{ position:relative; margin:20px auto; width:220px; height:2px; background:linear-gradient(90deg,transparent,var(--gold-deep),transparent); }
.nd2 .divide::after{ content:'\\2666'; position:absolute; left:50%; top:50%; transform:translate(-50%,-50%); color:var(--gold-deep); background:var(--cream); padding:0 10px; font-size:14px; }
.nd2 .ndate{ text-align:center; font-size:18px; color:var(--maroon); font-weight:600; }
.nd2 .nbody{ margin-top:26px; }
.nd2 .foot{ text-align:center; font-size:16px; color:var(--maroon); font-weight:600; padding-top:12px; }
.nd2 .foot .web{ margin-top:6px; color:var(--gold-deep); font-weight:700; letter-spacing:.08em; font-size:15px; }

/* ===== Design 3 — Modern Accent ===== */
.nd3{ background: var(--mk-bg, #fff); }
.nd3 .sidebar{ position:absolute; left:0; top:0; bottom:0; width:22px; background:linear-gradient(180deg,var(--maroon),var(--maroon-deep)); }
.nd3 .inner{ position:absolute; left:22px; right:0; top:0; bottom:0; padding:54px 56px; display:flex; flex-direction:column; }
.nd3 .top{ display:flex; align-items:center; justify-content:space-between; gap:18px; }
.nd3 .top img{ height:var(--mk-logo-size, 58px); }
.nd3 .top .dom{ font-family:var(--mk-body-font, var(--font-inter)),'Inter',sans-serif; font-size:15px; letter-spacing:.06em; color:var(--gold-deep); font-weight:700; }
.nd3 .kick{ margin-top:34px; font-size:14px; letter-spacing:.32em; color:var(--gold-deep); text-transform:uppercase; font-weight:700; }
.nd3 .ntitle{ margin-top:10px; font-weight:800; font-size:44px; line-height:1.14; color:var(--maroon); }
.nd3 .ndate{ margin-top:18px; align-self:flex-start; background:var(--maroon); color:#fff; font-size:17px; padding:8px 18px; border-radius:8px; font-weight:600; }
.nd3 .nbody{ margin-top:28px; }
.nd3 .foot{ border-top:2px solid var(--maroon); padding-top:16px; font-size:15px; color:var(--maroon); font-weight:600; }

/* ===== Design 4 — Formal Letterhead ===== */
.nd4{ background: var(--mk-bg, #fff); }
.nd4 .inner{ position:absolute; inset:0; padding:50px 60px; display:flex; flex-direction:column; }
.nd4 .lhead{ display:flex; align-items:center; gap:20px; padding-bottom:18px; border-bottom:3px solid var(--maroon); }
.nd4 .lhead img{ height:var(--mk-logo-size, 72px); }
.nd4 .lhead .meta{ flex:1; }
.nd4 .lhead .dom{ font-family:var(--mk-body-font, var(--font-inter)),'Inter',sans-serif; font-size:22px; color:var(--gold-deep); font-weight:800; letter-spacing:.04em; }
.nd4 .lhead .addr{ margin-top:5px; font-size:13px; color:var(--ink); opacity:.65; letter-spacing:.04em; }
.nd4 .noticehd{ text-align:center; margin-top:30px; font-family:var(--font-noto-serif-ml),'Noto Serif Malayalam',serif; font-size:24px; font-weight:700; color:var(--maroon); letter-spacing:.08em; }
.nd4 .noticehd span{ border-bottom:2px solid var(--gold-deep); padding-bottom:5px; }
.nd4 .ndate{ margin-top:24px; text-align:right; font-size:16px; color:var(--ink); font-weight:600; }
.nd4 .ntitle{ margin-top:8px; text-align:center; font-family:var(--font-noto-serif-ml),'Noto Serif Malayalam',serif; font-size:30px; font-weight:700; color:var(--maroon); line-height:1.2; }
.nd4 .nbody{ margin-top:22px; }
.nd4 .foot{ display:flex; align-items:baseline; justify-content:flex-end; font-size:17px; color:var(--maroon); font-weight:700; }
`;
}
