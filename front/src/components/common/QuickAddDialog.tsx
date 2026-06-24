import { useEffect, useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Loader2 } from 'lucide-react';

export interface QuickAddField {
  key: string;
  label: string;
  type?: 'text' | 'textarea' | 'select';
  placeholder?: string;
  required?: boolean;
  options?: { value: string; label: string }[];
  defaultValue?: string;
}

interface QuickAddDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  fields: QuickAddField[];
  onSubmit: (values: Record<string, string>) => Promise<void> | void;
  submitting?: boolean;
  /** Optional warning text shown above the buttons (e.g. branch required). */
  warning?: string;
  /** When true, the submit button is disabled regardless of field validity. */
  disabled?: boolean;
  submitLabel?: string;
}

/**
 * A reusable, config-driven quick-add popup. It collects the SAME fields a
 * normal create form collects, so quick-adds stay consistent across the app.
 */
export function QuickAddDialog({
  open,
  onOpenChange,
  title,
  description,
  fields,
  onSubmit,
  submitting,
  warning,
  disabled,
  submitLabel = 'Add',
}: QuickAddDialogProps) {
  const [values, setValues] = useState<Record<string, string>>({});

  // Reset to defaults each time the dialog opens.
  useEffect(() => {
    if (open) {
      const init: Record<string, string> = {};
      fields.forEach((f) => {
        init[f.key] = f.defaultValue ?? '';
      });
      setValues(init);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const setVal = (key: string, val: string) => setValues((prev) => ({ ...prev, [key]: val }));

  const requiredMissing = fields.some((f) => f.required && !values[f.key]?.trim());

  const handleSubmit = async () => {
    if (requiredMissing || disabled || submitting) return;
    await onSubmit(values);
  };

  const firstFieldKey = fields[0]?.key;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>
        <div className="space-y-3 py-1">
          {fields.map((f) => (
            <div key={f.key} className="space-y-1.5">
              <Label>
                {f.label}
                {f.required && <span className="text-destructive"> *</span>}
              </Label>
              {f.type === 'textarea' ? (
                <Textarea
                  rows={2}
                  value={values[f.key] ?? ''}
                  placeholder={f.placeholder}
                  onChange={(e) => setVal(f.key, e.target.value)}
                />
              ) : f.type === 'select' ? (
                <Select value={values[f.key] ?? ''} onValueChange={(v) => setVal(f.key, v)}>
                  <SelectTrigger>
                    <SelectValue placeholder={f.placeholder || 'Select…'} />
                  </SelectTrigger>
                  <SelectContent>
                    {(f.options || []).map((o) => (
                      <SelectItem key={o.value} value={o.value}>
                        {o.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                <Input
                  autoFocus={f.key === firstFieldKey}
                  value={values[f.key] ?? ''}
                  placeholder={f.placeholder}
                  onChange={(e) => setVal(f.key, e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      void handleSubmit();
                    }
                  }}
                />
              )}
            </div>
          ))}
          {warning && <p className="text-xs text-muted-foreground">{warning}</p>}
          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button
              type="button"
              onClick={() => void handleSubmit()}
              disabled={requiredMissing || disabled || submitting}
            >
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : submitLabel}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export default QuickAddDialog;
