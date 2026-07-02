import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { Search } from 'lucide-react';
import { useWebsiteList, useWebsiteSectionMutations } from '@/hooks/useWebsite';
import {
  SectionShell,
  RowCard,
  ImageUploadField,
  LabeledInput,
  LabeledTextarea,
  LabeledNumber,
  PublishedToggle,
  showError,
  type Toast,
  type Confirm,
} from './shared';
import type { SectionConfig, SectionItem } from './sectionConfigs';

function useDebouncedValue<T>(value: T, delay: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);
  return debounced;
}

/**
 * Generic section-list tab used for Facilities / Features / Programs /
 * Gallery / Testimonials — see sectionConfigs.tsx for the per-section
 * field/validation/row config. Replaces five near-identical hand-rolled tabs.
 */
export function SectionTab<T extends SectionItem>({
  config,
  toast,
  confirm,
}: {
  config: SectionConfig<T>;
  toast: Toast;
  confirm: Confirm;
}) {
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 300);
  const { data, isLoading, isError, error } = useWebsiteList<T>(config.section, debouncedSearch);
  const { create, update, remove } = useWebsiteSectionMutations(config.section);
  const items = data ?? [];

  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<T | null>(null);
  const [form, setForm] = useState<Record<string, any>>(config.emptyForm);

  useEffect(() => {
    if (isError) showError(toast, error, `Failed to load ${config.titlePlural.toLowerCase()}`);
  }, [isError]);

  const openNew = () => {
    setEditing(null);
    setForm(config.emptyForm);
    setOpen(true);
  };

  const openEdit = (item: T) => {
    setEditing(item);
    setForm(config.fromItem(item));
    setOpen(true);
  };

  const save = async () => {
    const validationError = config.validate(form);
    if (validationError) {
      toast({ title: 'Validation', description: validationError, variant: 'destructive' });
      return;
    }
    const payload = config.toPayload ? config.toPayload(form) : form;
    try {
      if (editing) await update.mutateAsync({ id: editing._id, data: payload });
      else await create.mutateAsync(payload);
      setOpen(false);
      toast({ title: 'Saved', description: `${config.titleSingular} saved.` });
    } catch (err) {
      showError(toast, err, `Failed to save ${config.titleSingular.toLowerCase()}`);
    }
  };

  const handleRemove = (item: T) => {
    confirm(
      {
        title: `Delete ${config.titleSingular.toLowerCase()}`,
        description: config.deleteDescription(item),
        variant: 'destructive',
      },
      async () => {
        try {
          await remove.mutateAsync(item._id);
        } catch (err) {
          showError(toast, err, 'Failed to delete');
        }
      }
    );
  };

  return (
    <div className="space-y-4">
      <div className="relative max-w-xs">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          className="pl-8"
          placeholder={`Search ${config.titlePlural.toLowerCase()}…`}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      <SectionShell title={config.titlePlural} onAdd={openNew} loading={isLoading} empty={items.length === 0}>
        {items.map((it) => {
          const row = config.getRow(it);
          return (
            <RowCard
              key={it._id}
              title={row.title}
              subtitle={row.subtitle}
              imageUrl={row.imageUrl}
              published={it.published}
              order={config.showOrder ? (it as any).order : undefined}
              onEdit={() => openEdit(it)}
              onDelete={() => handleRemove(it)}
            />
          );
        })}

        <Dialog open={open} onOpenChange={setOpen}>
          <DialogContent className="max-w-lg">
            <DialogHeader>
              <DialogTitle>{editing ? `Edit ${config.titleSingular}` : `New ${config.titleSingular}`}</DialogTitle>
            </DialogHeader>
            <div className="grid gap-3">
              {config.fields.map((f) => {
                switch (f.kind) {
                  case 'text':
                    return (
                      <LabeledInput
                        key={f.key}
                        label={f.label}
                        value={form[f.key] ?? ''}
                        onChange={(v) => setForm((p) => ({ ...p, [f.key]: v }))}
                      />
                    );
                  case 'textarea':
                    return (
                      <LabeledTextarea
                        key={f.key}
                        label={f.label}
                        value={form[f.key] ?? ''}
                        onChange={(v) => setForm((p) => ({ ...p, [f.key]: v }))}
                      />
                    );
                  case 'number':
                    return (
                      <LabeledNumber
                        key={f.key}
                        label={f.label}
                        value={form[f.key] ?? 0}
                        onChange={(v) => setForm((p) => ({ ...p, [f.key]: v }))}
                      />
                    );
                  case 'date':
                    return (
                      <div key={f.key} className="space-y-1.5">
                        <Label>{f.label}</Label>
                        <Input
                          type="date"
                          value={form[f.key] ?? ''}
                          onChange={(e) => setForm((p) => ({ ...p, [f.key]: e.target.value }))}
                        />
                      </div>
                    );
                  case 'image':
                    return (
                      <ImageUploadField
                        key={f.key}
                        label={f.label}
                        value={form[f.key] ?? ''}
                        onChange={(v) => setForm((p) => ({ ...p, [f.key]: v }))}
                        toast={toast}
                        aspect={f.aspect}
                      />
                    );
                  default:
                    return null;
                }
              })}
              <PublishedToggle
                value={form.published ?? true}
                onChange={(v) => setForm((p) => ({ ...p, published: v }))}
              />
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
              <Button onClick={save}>Save</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </SectionShell>
    </div>
  );
}

export default SectionTab;
