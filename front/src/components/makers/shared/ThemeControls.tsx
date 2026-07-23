import { useState } from 'react';
import { FONT_CATALOG } from '@/lib/fontCatalog';
import { MAKER_THEME_DEFAULTS, type MakerThemeParams } from '@/lib/makerTheme';
import { useMakerThemes, useSaveMakerTheme, useDeleteMakerTheme, type MakerKind } from '@/hooks/useMakerThemes';
import { useToast } from '@/hooks/use-toast';
import { MakerSection, makerInputCls } from './MakerShell';

const COLOR_FIELDS: { key: 'brand' | 'accent' | 'ink' | 'bg'; label: string }[] = [
  { key: 'brand', label: 'Primary' },
  { key: 'accent', label: 'Accent' },
  { key: 'ink', label: 'Text' },
  { key: 'bg', label: 'Paper' },
];

function ColorInput({
  label,
  value,
  fallback,
  onChange,
}: {
  label: string;
  value?: string;
  fallback: string;
  onChange: (v: string | undefined) => void;
}) {
  return (
    <label className="block">
      <span className="mb-1 flex items-center justify-between text-xs font-medium text-ink/60">
        <span>{label}</span>
        {value && (
          <button type="button" className="text-[10px] text-ink/40 hover:text-ink/70" onClick={() => onChange(undefined)}>
            Reset
          </button>
        )}
      </span>
      <span className="flex items-center gap-2">
        <input
          type="color"
          value={value || fallback}
          onChange={(e) => onChange(e.target.value)}
          className="h-9 w-9 shrink-0 cursor-pointer rounded-lg border border-black/10 bg-white p-0.5 shadow-[0_1px_2px_rgba(16,24,40,0.05)]"
        />
        <input
          type="text"
          value={value || ''}
          placeholder={fallback}
          onChange={(e) => onChange(e.target.value || undefined)}
          className={`${makerInputCls} !py-1.5 text-xs`}
        />
      </span>
    </label>
  );
}

function FontSelect({
  label,
  value,
  categories,
  onChange,
}: {
  label: string;
  value?: string;
  categories: ('sans' | 'serif' | 'display' | 'script')[];
  onChange: (v: string | undefined) => void;
}) {
  const options = FONT_CATALOG.filter((f) => categories.includes(f.category));
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-medium text-ink/60">{label}</span>
      <select
        value={value ?? ''}
        onChange={(e) => onChange(e.target.value || undefined)}
        className={`${makerInputCls} !py-1.5 text-xs`}
      >
        <option value="">Design default</option>
        {options.map((f) => (
          <option key={f.id} value={f.id} style={{ fontFamily: f.family }}>
            {f.name}
          </option>
        ))}
      </select>
    </label>
  );
}

/**
 * Parameterized theme editor: colours + fonts on top of the selected design
 * template, plus org-wide save/load of named custom themes.
 */
export function ThemeControls({
  maker,
  baseTemplate,
  value,
  onChange,
  orgBrand,
}: {
  maker: MakerKind;
  baseTemplate: string;
  value: MakerThemeParams;
  onChange: (next: MakerThemeParams) => void;
  /** Org primary colour (shown as the effective default for "Primary"). */
  orgBrand?: string;
}) {
  const { data: themes = [] } = useMakerThemes(maker);
  const saveTheme = useSaveMakerTheme(maker);
  const deleteTheme = useDeleteMakerTheme(maker);
  const { toast } = useToast();
  const [saveName, setSaveName] = useState('');
  const [selectedId, setSelectedId] = useState('');

  const fallbacks: Record<string, string> = {
    brand: orgBrand || MAKER_THEME_DEFAULTS.brand,
    accent: MAKER_THEME_DEFAULTS.accent,
    ink: MAKER_THEME_DEFAULTS.ink,
    bg: '#ffffff',
  };

  const set = (patch: Partial<MakerThemeParams>) => onChange({ ...value, ...patch });

  const onSave = async () => {
    const name = saveName.trim();
    if (!name) {
      toast({ title: 'Give the theme a name first', variant: 'destructive' });
      return;
    }
    try {
      const existing = themes.find((t) => t.name.toLowerCase() === name.toLowerCase());
      await saveTheme.mutateAsync({ id: existing?._id, name, baseTemplate, params: value });
      toast({ title: 'Theme saved', description: `“${name}” is now available to your whole organization.` });
      setSaveName('');
    } catch (err: any) {
      toast({
        title: 'Could not save theme',
        description: err?.response?.data?.message || 'Please try again.',
        variant: 'destructive',
      });
    }
  };

  return (
    <MakerSection title="Theme" hint="Fine-tune colours and fonts on top of the selected design.">
      {themes.length > 0 && (
        <div className="mt-3 flex items-center gap-2">
          <select
            value={selectedId}
            onChange={(e) => {
              const id = e.target.value;
              setSelectedId(id);
              const t = themes.find((x) => x._id === id);
              if (t) onChange(t.params ?? {});
            }}
            className={`${makerInputCls} !py-1.5 text-xs`}
          >
            <option value="">Load saved theme…</option>
            {themes.map((t) => (
              <option key={t._id} value={t._id}>
                {t.name}
              </option>
            ))}
          </select>
          {selectedId && (
            <button
              type="button"
              className="shrink-0 text-xs font-medium text-red-600 hover:underline"
              onClick={async () => {
                try {
                  await deleteTheme.mutateAsync(selectedId);
                  setSelectedId('');
                  toast({ title: 'Theme deleted' });
                } catch {
                  toast({ title: 'Could not delete theme', variant: 'destructive' });
                }
              }}
            >
              Delete
            </button>
          )}
        </div>
      )}

      <div className="mt-4 grid grid-cols-2 gap-3">
        {COLOR_FIELDS.map((f) => (
          <ColorInput
            key={f.key}
            label={f.label}
            value={value[f.key] as string | undefined}
            fallback={fallbacks[f.key]}
            onChange={(v) => set({ [f.key]: v })}
          />
        ))}
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3">
        <FontSelect
          label="Heading font"
          value={value.headingFont}
          categories={['display', 'serif', 'sans']}
          onChange={(v) => set({ headingFont: v })}
        />
        <FontSelect
          label="Body font"
          value={value.bodyFont}
          categories={['sans', 'serif']}
          onChange={(v) => set({ bodyFont: v })}
        />
      </div>

      <div className="mt-4 flex items-center gap-2 border-t border-black/10 pt-4">
        <input
          type="text"
          value={saveName}
          onChange={(e) => setSaveName(e.target.value)}
          placeholder="Save as… e.g. Sports Day 2026"
          className={`${makerInputCls} !py-1.5 text-xs`}
        />
        <button
          type="button"
          onClick={onSave}
          disabled={saveTheme.isPending}
          className="shrink-0 rounded-full bg-brand px-3 py-1.5 text-xs font-medium text-white transition hover:bg-brand-700 disabled:opacity-60"
        >
          {saveTheme.isPending ? 'Saving…' : 'Save theme'}
        </button>
      </div>

      {Object.keys(value).length > 0 && (
        <button
          type="button"
          className="mt-2 text-xs font-medium text-ink/50 hover:text-ink/80"
          onClick={() => {
            onChange({});
            setSelectedId('');
          }}
        >
          Reset all theme overrides
        </button>
      )}
    </MakerSection>
  );
}
