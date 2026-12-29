"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import { addImageToGalleryAction, uploadMakerImage } from "@/lib/actions";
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
 * Program "Photo Frame" maker (admin only).
 * Frame a landscape program photo with the school logo and the program name.
 * Pick one of several frame styles, upload a (landscape) photo — it is
 * auto-fitted (object-fit:cover) into the frame — then download a high-res PNG.
 */

type FrameId = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;

const FRAMES: { id: FrameId; name: string; hint: string }[] = [
  { id: 1, name: "Classic Border", hint: "Maroon frame + logo bar" },
  { id: 2, name: "Gold Corners", hint: "Full photo, gold corners" },
  { id: 3, name: "Bottom Banner", hint: "Photo with gradient banner" },
  { id: 4, name: "Top Ribbon", hint: "Maroon header bar" },
  { id: 5, name: "Side Panel", hint: "Left brand panel" },
  { id: 6, name: "Cinematic", hint: "Black letterbox bars" },
  { id: 7, name: "Ivory Card", hint: "Light double frame" },
  { id: 8, name: "Festive Gold", hint: "Ornate gold + ribbon" },
];

const cornerSvg = (
  <svg viewBox="0 0 120 120" fill="none" strokeWidth="1.6" strokeLinecap="round" style={{ stroke: "var(--mk-accent)" }}>
    <path d="M6 54 Q6 6 54 6" />
    <path d="M14 60 Q14 14 60 14" opacity=".55" />
    <path d="M6 54 q22 -2 30 -28" opacity=".8" />
    <path d="M54 6 q-2 22 -28 30" opacity=".8" />
    <circle cx="6" cy="54" r="2.6" style={{ fill: "var(--mk-accent)" }} stroke="none" />
    <circle cx="54" cy="6" r="2.6" style={{ fill: "var(--mk-accent)" }} stroke="none" />
    <path d="M30 30 l10 0 M30 30 l0 10" />
    <circle cx="30" cy="30" r="3.2" />
  </svg>
);

function slugify(s: string) {
  return s.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "program";
}

type FrameBranding = { whiteLogo?: string; logo?: string; schoolName: string; tagline: string };

type FrameProps = { name: string; sub: string; photo: string | null; branding: FrameBranding };

function Photo({ photo }: { photo: string | null }) {
  if (photo) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img className="cover" src={photo} alt="Program" />;
  }
  return (
    <div className="ph">
      <div className="ic">&#128247;</div>
      <div className="tx">Upload Photo</div>
    </div>
  );
}

/* ---- Frame 1 ---- */
function Frame1({ name, sub, photo, branding }: FrameProps) {
  return (
    <>
      <div className="edge" />
      <div className="edge2" />
      <div className="photo" data-edit="photo"><Photo photo={photo} /></div>
      <div className="bar">
        {branding.whiteLogo && <img src={branding.whiteLogo} alt={branding.schoolName} data-edit="logo" />}
        <div className="txt">
          <div className={`cz pname${name ? "" : " ghost"}`} data-edit="name">{name || "Program Name"}</div>
          {sub ? <div className="psub" data-edit="sub">{sub}</div> : null}
        </div>
      </div>
    </>
  );
}

/* ---- Frame 2 ---- */
function Frame2({ name, sub, photo, branding }: FrameProps) {
  return (
    <>
      <div className="photo" data-edit="photo"><Photo photo={photo} /></div>
      <div className="grad" />
      <div className="corner tl">{cornerSvg}</div>
      <div className="corner tr">{cornerSvg}</div>
      <div className="corner bl">{cornerSvg}</div>
      <div className="corner br">{cornerSvg}</div>
      <div className="logo">
        {branding.whiteLogo && <img src={branding.whiteLogo} alt={branding.schoolName} data-edit="logo" />}
      </div>
      <div className="foot">
        <div className={`cz pname${name ? "" : " ghost"}`} data-edit="name">{name || "Program Name"}</div>
        <div className="uline" />
        {sub ? <div className="psub" data-edit="sub">{sub}</div> : null}
      </div>
    </>
  );
}

/* ---- Frame 3 ---- */
function Frame3({ name, sub, photo, branding }: FrameProps) {
  return (
    <>
      <div className="photo" data-edit="photo"><Photo photo={photo} /></div>
      <div className="band" />
      <div className="row">
        {branding.whiteLogo && <img src={branding.whiteLogo} alt={branding.schoolName} data-edit="logo" />}
        <div className="txt">
          <div className="kick">{branding.schoolName}</div>
          <div className={`cz pname${name ? "" : " ghost"}`} data-edit="name">{name || "Program Name"}</div>
          {sub ? <div className="psub" data-edit="sub">{sub}</div> : null}
        </div>
      </div>
    </>
  );
}

/* ---- Frame 4 ---- */
function Frame4({ name, sub, photo, branding }: FrameProps) {
  return (
    <>
      <div className="top">
        {branding.whiteLogo && <img src={branding.whiteLogo} alt={branding.schoolName} data-edit="logo" />}
        <div className="txt">
          <div className={`cz pname${name ? "" : " ghost"}`} data-edit="name">{name || "Program Name"}</div>
          {sub ? <div className="psub" data-edit="sub">{sub}</div> : null}
        </div>
      </div>
      <div className="rule" />
      <div className="photo" data-edit="photo"><Photo photo={photo} /></div>
    </>
  );
}

/* ---- Frame 5 ---- */
function Frame5({ name, sub, photo, branding }: FrameProps) {
  return (
    <>
      <div className="panel">
        {branding.whiteLogo && <img src={branding.whiteLogo} alt={branding.schoolName} data-edit="logo" />}
        <div className="mid">
          <div className="kick">{branding.schoolName}</div>
          <div className={`cz pname${name ? "" : " ghost"}`} data-edit="name">{name || "Program Name"}</div>
          {sub ? <div className="psub" data-edit="sub">{sub}</div> : null}
        </div>
        <div className="tag">{branding.tagline}</div>
      </div>
      <div className="rule" />
      <div className="photo" data-edit="photo"><Photo photo={photo} /></div>
    </>
  );
}

/* ---- Frame 6 ---- */
function Frame6({ name, sub, photo, branding }: FrameProps) {
  return (
    <>
      <div className="top">
        {branding.whiteLogo && <img src={branding.whiteLogo} alt={branding.schoolName} data-edit="logo" />}
        <span className="nm">{branding.schoolName}</span>
      </div>
      <div className="photo" data-edit="photo"><Photo photo={photo} /></div>
      <div className="bot">
        <div className={`cz pname${name ? "" : " ghost"}`} data-edit="name">{name || "Program Name"}</div>
        {sub ? <div className="psub" data-edit="sub">{sub}</div> : null}
      </div>
    </>
  );
}

/* ---- Frame 7 ---- */
function Frame7({ name, sub, photo, branding }: FrameProps) {
  return (
    <>
      <div className="f1" />
      <div className="f2" />
      <div className="photo" data-edit="photo"><Photo photo={photo} /></div>
      <div className="cap">
        {branding.logo && <img src={branding.logo} alt={branding.schoolName} data-edit="logo" />}
        <div className="bar" />
        <div className="txt">
          <div className={`cz pname${name ? "" : " ghost"}`} data-edit="name">{name || "Program Name"}</div>
          {sub ? <div className="psub" data-edit="sub">{sub}</div> : null}
        </div>
      </div>
    </>
  );
}

/* ---- Frame 8 ---- */
function Frame8({ name, sub, photo, branding }: FrameProps) {
  return (
    <>
      <div className="bgpat" />
      <div className="corner tl">{cornerSvg}</div>
      <div className="corner tr">{cornerSvg}</div>
      <div className="corner bl">{cornerSvg}</div>
      <div className="corner br">{cornerSvg}</div>
      <div className="logo">
        {branding.whiteLogo && <img src={branding.whiteLogo} alt={branding.schoolName} data-edit="logo" />}
      </div>
      <div className="photo" data-edit="photo"><Photo photo={photo} /></div>
      <div className="ribbon">
        <div className={`cz pname${name ? "" : " ghost"}`} data-edit="name">{name || "Program Name"}</div>
        {sub ? <div className="psub" data-edit="sub">{sub}</div> : null}
      </div>
    </>
  );
}

const FRAME_BG: Record<FrameId, string> = {
  1: "#7A1F35",
  2: "#3f0f1d",
  3: "#3f0f1d",
  4: "#7A1F35",
  5: "#7A1F35",
  6: "#000000",
  7: "#F4EEE3",
  8: "#3f0f1d",
};

type Orient = "landscape" | "portrait";

export default function PhotoFrameMaker() {
  const { toast } = useToast();
  const branding = useMakerBranding();

  const [frame, setFrame] = useState<FrameId>(1);
  const [orient, setOrient] = useState<Orient>("landscape");
  const [name, setName] = useState("");
  const [sub, setSub] = useState("");
  const [photo, setPhoto] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [themeParams, setThemeParams] = useState<MakerThemeParams>({});
  const [brandOverrides, setBrandOverrides] = useState<BrandOverrides>({});

  const frameRef = useRef<HTMLDivElement>(null);

  const W = orient === "portrait" ? 800 : 1200;
  const H = orient === "portrait" ? 1200 : 800;

  const theme = useMemo(
    () => resolveMakerTheme(themeParams, branding.primaryColor),
    [themeParams, branding.primaryColor],
  );
  const bg = theme.bg ?? FRAME_BG[frame];
  const css = useMemo(() => frameCss(theme), [theme]);
  const themeVars = useMemo(() => makerThemeCssVars(theme), [theme]);

  const frameBranding: FrameBranding = useMemo(
    () => ({
      whiteLogo: brandOverrides.whiteLogo?.url ?? branding.whiteLogo.url,
      logo: brandOverrides.logo?.url ?? branding.logo.url,
      schoolName: branding.schoolName,
      tagline: branding.tagline,
    }),
    [branding, brandOverrides],
  );

  const sizeVars = useMemo(() => {
    const v: Record<string, string> = { ...themeVars };
    const logoH = brandOverrides.logo?.height ?? branding.logo.height;
    if (logoH) v["--mk-logo-size"] = `${logoH}px`;
    return v;
  }, [themeVars, branding, brandOverrides]);

  const { capturePng, captureBlob, downloadPng, busy } = useMakerExport(frameRef, { pixelRatio: 3 });

  const onPhoto = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setPhoto(typeof reader.result === "string" ? reader.result : null);
    reader.readAsDataURL(file);
  }, []);

  const onDownload = useCallback(async () => {
    try {
      await downloadPng(`${brandSlug()}-frame-f${frame}-${orient === "portrait" ? "portrait" : "landscape"}-${slugify(name)}.png`, bg);
    } catch (err) {
      console.error(err);
      toast({
        title: "Could not generate the frame",
        description: "Please try again. If a logo was just changed, wait a moment for it to load.",
        variant: "destructive",
      });
    }
  }, [downloadPng, frame, orient, name, bg, toast]);

  const onAddToGallery = useCallback(async () => {
    setSaving(true);
    try {
      const blob = await captureBlob(bg);
      if (!blob) throw new Error("Could not render the frame.");
      const fileName = `frame-f${frame}-${orient}-${slugify(name)}.png`;
      const url = await uploadMakerImage(blob, fileName);
      const res = await addImageToGalleryAction(url, name.trim(), "Events");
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
  }, [captureBlob, bg, frame, orient, name, toast]);

  const props: FrameProps = { name, sub, photo, branding: frameBranding };

  /* --------------------- Canva-style canvas editing -------------------- */

  const elements = useMemo<EditableDef[]>(() => {
    const logoKey = frame === 7 ? "logo" : "whiteLogo";
    return [
      { id: "canvas", label: "Photo frame", kind: "canvas", locked: true },
      {
        id: "logo",
        label: "Logo",
        kind: "image",
        image: { set: (url) => setBrandOverrides((p) => ({ ...p, [logoKey]: { ...(p[logoKey] ?? {}), url } })) },
      },
      { id: "photo", label: "Photo", kind: "image", image: { set: (url) => setPhoto(url) } },
      { id: "name", label: "Program name", kind: "text", text: { value: name, set: setName } },
      { id: "sub", label: "Date / venue", kind: "text", text: { value: sub, set: setSub } },
    ];
  }, [frame, name, sub]);

  const editor = useEditor(`${frame}-${orient}`, elements);

  const onThemeColor = useCallback(
    (key: ThemeColorKey, v: string) => setThemeParams((p) => ({ ...p, [key]: v })),
    [],
  );

  /* --------------------------- Save / projects ------------------------- */

  const project = useMakerProject("photoframe", {
    deriveName: () => (name.trim() ? `${name.trim()} — frame` : "Untitled frame"),
    getSnapshot: () => ({
      frame, orient, name, sub, photo, themeParams, brandOverrides, editor: editor.serialize(),
    }),
    applySnapshot: (s: any) => {
      setFrame(s.frame ?? 1);
      setOrient(s.orient ?? "landscape");
      setName(s.name ?? "");
      setSub(s.sub ?? "");
      setPhoto(s.photo ?? null);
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
      title="Photo Frame"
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
          <MakerSection title="Frame details" hint="Choose an orientation and frame, add the program name and upload a photo.">
            <div className="mt-4">
              <span className="mb-2 block text-sm font-medium text-ink/70">Orientation</span>
              <div className="grid grid-cols-2 gap-2">
                {([
                  { id: "landscape", label: "Landscape", hint: "Wide photo (1200×800)" },
                  { id: "portrait", label: "Portrait", hint: "Tall photo (800×1200)" },
                ] as { id: Orient; label: string; hint: string }[]).map((o) => {
                  const active = o.id === orient;
                  return (
                    <button
                      key={o.id}
                      type="button"
                      onClick={() => setOrient(o.id)}
                      className={`rounded-xl border px-3 py-2 text-left transition-all ${
                        active
                          ? "border-brand bg-brand/[0.05] ring-1 ring-brand/25"
                          : "border-black/10 bg-white hover:border-brand/30 hover:shadow-sm"
                      }`}
                    >
                      <span className={`block text-sm font-semibold ${active ? "text-brand" : "text-ink"}`}>
                        {o.label}
                      </span>
                      <span className="block text-xs text-ink/50">{o.hint}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="mt-5">
              <span className="mb-2 block text-sm font-medium text-ink/70">Frame</span>
              <DesignPicker options={FRAMES} value={frame} onChange={(id) => setFrame(id as FrameId)} />
            </div>
          </MakerSection>

          {/* Theme */}
          <ThemeControls
            maker="photoframe"
            baseTemplate={String(frame)}
            value={themeParams}
            onChange={setThemeParams}
            orgBrand={branding.primaryColor}
          />
        </>
          ),
        },
        {
          id: "content",
          label: "Program",
          icon: FileText,
          content: (
        <>
          <MakerSection title="Program">
            <div className="mt-4 space-y-4">
              <label className="block">
                <span className="mb-1 block text-sm font-medium text-ink/70">Program Name</span>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. International Yoga Day"
                  className={makerInputCls}
                />
              </label>

              <label className="block">
                <span className="mb-1 block text-sm font-medium text-ink/70">Date / Venue <span className="text-ink/40">(optional)</span></span>
                <input
                  type="text"
                  value={sub}
                  onChange={(e) => setSub(e.target.value)}
                  placeholder="e.g. 21 June 2026 · School Grounds"
                  className={makerInputCls}
                />
              </label>

              <label className="block">
                <span className="mb-1 block text-sm font-medium text-ink/70">Program Photo</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/avif"
                  onChange={onPhoto}
                  className="block w-full text-sm text-ink/70 file:mr-3 file:rounded-full file:border-0 file:bg-brand/10 file:px-4 file:py-2 file:text-sm file:font-medium file:text-brand hover:file:bg-brand/20"
                />
                <p className="mt-1 text-xs text-ink/45">
                  The photo is auto-fitted into the frame for the selected orientation.
                </p>
              </label>

              <button
                type="button"
                onClick={onAddToGallery}
                disabled={saving || busy}
                className="w-full rounded-full border border-brand px-5 py-3 text-sm font-semibold text-brand transition hover:bg-brand/5 disabled:opacity-60"
              >
                {saving ? "Adding to Gallery…" : "Add to Gallery"}
              </button>
              <p className="text-center text-xs text-ink/45">
                “Add to Gallery” generates the image and publishes it to the public gallery automatically.
              </p>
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
          {/* Logos */}
          <BrandAssetPanel overrides={brandOverrides} onOverridesChange={setBrandOverrides} kinds={["logo", "whiteLogo"]} />
        </>
          ),
        },
      ]}
    >
      <EditorCanvas
        ref={frameRef}
        width={W}
        height={H}
        css={css}
        themeVars={sizeVars}
        editor={editor}
        theme={theme}
        bgDefault={FRAME_BG[frame]}
        onThemeColor={onThemeColor}
      >
        <div className={`zframe zf${frame}${orient === "portrait" ? " portrait" : ""}`} data-edit="canvas">
          {frame === 1 && <Frame1 {...props} />}
          {frame === 2 && <Frame2 {...props} />}
          {frame === 3 && <Frame3 {...props} />}
          {frame === 4 && <Frame4 {...props} />}
          {frame === 5 && <Frame5 {...props} />}
          {frame === 6 && <Frame6 {...props} />}
          {frame === 7 && <Frame7 {...props} />}
          {frame === 8 && <Frame8 {...props} />}
        </div>
      </EditorCanvas>
    </EditorShell>
  );
}

/* -------------------------------- Styles -------------------------------- */

/** Design stylesheet, parameterized by the resolved theme (memoized per theme). */
function frameCss(t: ResolvedMakerTheme): string {
  const BRAND = t.brand;
  const BRAND700 = t.brand700;
  const ACCENT = t.accent;
  const INK = t.ink;
  const accentEnc = encodeURIComponent(ACCENT);

  return `
.zframe, .zframe *{ margin:0; padding:0; box-sizing:border-box; }
.zframe{
  --maroon:${BRAND}; --maroon-deep:${BRAND700}; --maroon-glow:#9c3550;
  --gold:${ACCENT}; --gold-deep:#B9924E; --gold-lite:#FBEFD2;
  --ink:${INK}; --white:#F7F5F2; --cream:#F4EEE3;
  width:1200px; height:800px; position:relative; overflow:hidden;
  font-family:var(--mk-body-font, var(--font-inter)),'Inter','Helvetica Neue',Arial,sans-serif; color:var(--white);
}
.zframe .cover{ width:100%; height:100%; object-fit:cover; display:block; }
.zframe .ph{ width:100%; height:100%; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:14px;
  background:linear-gradient(150deg,#6d1a2e,#470f1f); }
.zframe .ph .ic{ font-size:64px; color:${ACCENT}80; }
.zframe .ph .tx{ font-size:15px; letter-spacing:.3em; color:${ACCENT}a6; text-transform:uppercase; }
.zframe .ghost{ opacity:.45; }
.zframe .cz{ font-family:var(--mk-heading-font, var(--font-cinzel)),'Cinzel',serif; }
/* Long program names must wrap to (max) two lines and never overflow,
   in both landscape and portrait, across every frame. */
.zframe .pname{
  overflow-wrap:anywhere; word-break:break-word; hyphens:auto;
  display:-webkit-box; -webkit-box-orient:vertical; -webkit-line-clamp:2; overflow:hidden;
}

/* ===== Frame 1 — Classic Border ===== */
.zf1{ background: var(--mk-bg, var(--maroon)); }
.zf1 .edge{ position:absolute; inset:22px; border:2px solid var(--gold-deep); }
.zf1 .edge2{ position:absolute; inset:27px; border:1px solid ${ACCENT}66; }
.zf1 .photo{ position:absolute; left:36px; right:36px; top:36px; height:548px; overflow:hidden; background:#3f0f1d;
  box-shadow:0 6px 22px rgba(24,8,14,.45); }
.zf1 .bar{ position:absolute; left:36px; right:36px; bottom:36px; height:152px; display:flex; align-items:center;
  justify-content:space-between; padding:0 30px; }
.zf1 .bar img{ height:var(--mk-logo-size, 84px); }
.zf1 .bar .txt{ text-align:right; max-width:62%; }
.zf1 .bar .pname{ font-weight:700; font-size:32px; line-height:1.1; color:var(--gold-lite); text-transform:uppercase; letter-spacing:.03em; }
.zf1 .bar .psub{ margin-top:8px; font-size:14px; letter-spacing:.22em; color:${ACCENT}d9; text-transform:uppercase; }

/* ===== Frame 2 — Gold Corners (full bleed) ===== */
.zf2{ background: var(--mk-bg, #3f0f1d); }
.zf2 .photo{ position:absolute; inset:0; }
.zf2 .grad{ position:absolute; inset:0;
  background:linear-gradient(180deg, rgba(24,8,14,.5) 0%, rgba(24,8,14,0) 26%, rgba(24,8,14,0) 50%, rgba(24,8,14,.8) 100%); }
.zf2 .corner{ position:absolute; width:120px; height:120px; }
.zf2 .corner svg{ width:100%; height:100%; }
.zf2 .corner.tl{ top:30px; left:30px; } .zf2 .corner.tr{ top:30px; right:30px; transform:scaleX(-1); }
.zf2 .corner.bl{ bottom:30px; left:30px; transform:scaleY(-1); } .zf2 .corner.br{ bottom:30px; right:30px; transform:scale(-1,-1); }
.zf2 .logo{ position:absolute; top:40px; left:46px; }
.zf2 .logo img{ height:var(--mk-logo-size, 62px); filter:drop-shadow(0 2px 6px rgba(0,0,0,.5)); }
.zf2 .foot{ position:absolute; left:60px; right:60px; bottom:54px; text-align:center; }
.zf2 .pname{ font-weight:700; font-size:40px; line-height:1.08; color:#fff; text-transform:uppercase; letter-spacing:.03em;
  text-shadow:0 2px 12px rgba(0,0,0,.55); }
.zf2 .uline{ width:130px; height:2px; margin:16px auto 0; background:linear-gradient(90deg,transparent,var(--gold),transparent); }
.zf2 .psub{ margin-top:14px; font-size:15px; letter-spacing:.28em; color:var(--gold-lite); text-transform:uppercase; }

/* ===== Frame 3 — Bottom Banner ===== */
.zf3{ background: var(--mk-bg, var(--maroon-deep)); }
.zf3 .photo{ position:absolute; inset:0; }
.zf3 .band{ position:absolute; left:0; right:0; bottom:0; height:250px;
  background:linear-gradient(180deg, rgba(63,15,29,0) 0%, rgba(63,15,29,.8) 52%, var(--maroon-deep) 100%); }
.zf3 .row{ position:absolute; left:54px; right:54px; bottom:46px; display:flex; align-items:flex-end; justify-content:space-between; gap:28px; }
.zf3 .row img{ height:var(--mk-logo-size, 72px); }
.zf3 .txt{ text-align:right; max-width:70%; }
.zf3 .kick{ font-size:13px; letter-spacing:.34em; color:var(--gold); text-transform:uppercase; margin-bottom:10px; }
.zf3 .pname{ font-weight:700; font-size:36px; line-height:1.08; color:var(--gold-lite); text-transform:uppercase; letter-spacing:.03em; }
.zf3 .psub{ margin-top:8px; font-size:14px; letter-spacing:.22em; color:${ACCENT}d9; text-transform:uppercase; }

/* ===== Frame 4 — Top Ribbon ===== */
.zf4{ background: var(--mk-bg, var(--maroon)); }
.zf4 .top{ position:absolute; top:0; left:0; right:0; height:158px; background:var(--maroon);
  display:flex; align-items:center; padding:0 50px; gap:28px; z-index:2; }
.zf4 .top img{ height:var(--mk-logo-size, 80px); }
.zf4 .top .txt{ border-left:1px solid ${ACCENT}73; padding-left:28px; }
.zf4 .top .pname{ font-weight:700; font-size:30px; line-height:1.1; color:var(--gold-lite); text-transform:uppercase; letter-spacing:.03em; }
.zf4 .top .psub{ margin-top:6px; font-size:13px; letter-spacing:.24em; color:${ACCENT}cc; text-transform:uppercase; }
.zf4 .rule{ position:absolute; top:158px; left:0; right:0; height:4px; z-index:2;
  background:linear-gradient(90deg,var(--gold-deep),var(--gold-lite),var(--gold-deep)); }
.zf4 .photo{ position:absolute; top:162px; left:0; right:0; bottom:0; }

/* ===== Frame 5 — Side Panel ===== */
.zf5{ background: var(--mk-bg, var(--maroon)); }
.zf5 .panel{ position:absolute; left:0; top:0; bottom:0; width:392px; padding:56px 40px; display:flex; flex-direction:column; overflow:hidden; z-index:2; }
.zf5 .panel img{ height:var(--mk-logo-size, 78px); }
.zf5 .panel .mid{ margin-top:auto; margin-bottom:auto; }
.zf5 .panel .kick{ font-size:13px; letter-spacing:.34em; color:var(--gold); text-transform:uppercase; margin-bottom:16px; }
.zf5 .panel .pname{ font-weight:700; font-size:32px; line-height:1.14; color:var(--gold-lite); text-transform:uppercase; letter-spacing:.02em; word-break:break-word; }
.zf5 .panel .psub{ margin-top:14px; font-size:14px; letter-spacing:.2em; color:${ACCENT}d9; text-transform:uppercase; }
.zf5 .panel .tag{ font-size:12px; letter-spacing:.26em; color:${ACCENT}99; text-transform:uppercase; }
.zf5 .rule{ position:absolute; left:392px; top:0; bottom:0; width:3px; z-index:2;
  background:linear-gradient(180deg,var(--gold-deep),var(--gold-lite),var(--gold-deep)); }
.zf5 .photo{ position:absolute; left:395px; right:0; top:0; bottom:0; }

/* ===== Frame 6 — Cinematic ===== */
.zf6{ background: var(--mk-bg, #000); }
.zf6 .photo{ position:absolute; left:0; right:0; top:118px; bottom:118px; }
.zf6 .top{ position:absolute; top:0; left:0; right:0; height:118px; display:flex; align-items:center; justify-content:center; gap:20px; }
.zf6 .top img{ height:var(--mk-logo-size, 60px); }
.zf6 .top .nm{ font-size:14px; letter-spacing:.4em; color:var(--gold-lite); text-transform:uppercase; }
.zf6 .bot{ position:absolute; bottom:0; left:0; right:0; height:118px; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:8px; padding:0 60px; }
.zf6 .bot .pname{ font-weight:700; font-size:32px; line-height:1.05; color:var(--gold-lite); text-transform:uppercase; letter-spacing:.06em; text-align:center; }
.zf6 .bot .psub{ font-size:13px; letter-spacing:.3em; color:${ACCENT}b3; text-transform:uppercase; }

/* ===== Frame 7 — Ivory Card ===== */
.zf7{ background: var(--mk-bg, var(--cream)); color:var(--ink); }
.zf7 .f1{ position:absolute; inset:24px; border:3px solid var(--maroon); }
.zf7 .f2{ position:absolute; inset:32px; border:1px solid var(--gold-deep); }
.zf7 .photo{ position:absolute; left:48px; right:48px; top:48px; height:512px; overflow:hidden; background:#e3d4bd;
  box-shadow:0 8px 22px rgba(122,31,53,.18); }
.zf7 .cap{ position:absolute; left:48px; right:48px; bottom:52px; display:flex; align-items:center; justify-content:center; gap:26px; }
.zf7 .cap img{ height:var(--mk-logo-size, 62px); }
.zf7 .cap .bar{ width:1px; height:64px; background:var(--gold-deep); }
.zf7 .cap .txt{ text-align:left; max-width:60%; }
.zf7 .cap .pname{ font-weight:700; font-size:32px; line-height:1.1; color:var(--maroon); text-transform:uppercase; letter-spacing:.03em; }
.zf7 .cap .psub{ margin-top:8px; font-size:13px; letter-spacing:.22em; color:var(--gold-deep); text-transform:uppercase; }

/* ===== Frame 8 — Festive Gold ===== */
.zf8{ background: var(--mk-bg, var(--maroon-deep)); }
.zf8 .bgpat{ position:absolute; inset:0; opacity:.1; mix-blend-mode:screen;
  background-image:url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='120' height='120' viewBox='0 0 120 120'><g fill='none' stroke='${accentEnc}' stroke-width='1'><circle cx='60' cy='60' r='30'/><path d='M60 12 C44 32 44 88 60 108 C76 88 76 32 60 12 Z'/></g></svg>");
  background-size:150px 150px; }
.zf8 .logo{ position:absolute; top:34px; left:0; right:0; display:flex; justify-content:center; }
.zf8 .logo img{ height:var(--mk-logo-size, 70px); }
.zf8 .corner{ position:absolute; width:108px; height:108px; }
.zf8 .corner svg{ width:100%; height:100%; }
.zf8 .corner.tl{ top:24px; left:24px; } .zf8 .corner.tr{ top:24px; right:24px; transform:scaleX(-1); }
.zf8 .corner.bl{ bottom:24px; left:24px; transform:scaleY(-1); } .zf8 .corner.br{ bottom:24px; right:24px; transform:scale(-1,-1); }
.zf8 .photo{ position:absolute; left:46px; right:46px; top:128px; height:506px; overflow:hidden;
  border:3px solid var(--gold-deep); background:#470f1f; }
.zf8 .ribbon{ position:absolute; left:50%; bottom:58px; transform:translateX(-50%); text-align:center;
  background:linear-gradient(180deg,var(--gold-lite),var(--gold)); color:var(--maroon-deep);
  padding:14px 56px; border-radius:6px; box-shadow:0 6px 16px rgba(0,0,0,.4); max-width:80%; }
.zf8 .ribbon .pname{ font-weight:700; font-size:30px; line-height:1.08; text-transform:uppercase; letter-spacing:.04em; }
.zf8 .ribbon .psub{ margin-top:6px; font-size:13px; letter-spacing:.2em; color:var(--maroon); text-transform:uppercase; }

/* ===== Portrait (800×1200) overrides ===== */
/* Frames 2, 3, 4, 6 already use full-bleed / spanning bands and adapt automatically. */
.zframe.portrait{ width:800px; height:1200px; }

/* Frame 1 — taller photo, banner stays at the bottom */
.portrait.zf1 .photo{ height:auto; bottom:204px; }

/* Frame 5 — side panel becomes a top brand band */
.portrait.zf5 .panel{ left:0; right:0; top:0; bottom:auto; width:auto; height:288px;
  flex-direction:row; align-items:center; gap:34px; padding:44px 54px; }
.portrait.zf5 .panel img{ height:var(--mk-logo-size, 88px); }
.portrait.zf5 .panel .mid{ margin:0; flex:1; }
.portrait.zf5 .panel .pname{ font-size:40px; }
.portrait.zf5 .panel .tag{ display:none; }
.portrait.zf5 .rule{ left:0; right:0; top:288px; bottom:auto; width:auto; height:3px;
  background:linear-gradient(90deg,var(--gold-deep),var(--gold-lite),var(--gold-deep)); }
.portrait.zf5 .photo{ left:0; right:0; top:291px; bottom:0; }

/* Frame 7 — taller portrait photo */
.portrait.zf7 .photo{ height:auto; bottom:176px; }

/* Frame 8 — taller portrait photo */
.portrait.zf8 .photo{ height:auto; bottom:160px; }
`;
}
