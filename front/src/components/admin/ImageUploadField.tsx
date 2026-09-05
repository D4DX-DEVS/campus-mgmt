import { useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Upload, X, Loader2 } from 'lucide-react';

interface ImageUploadFieldProps {
  label: string;
  value: string;
  onUpload: (file: File) => void | Promise<void>;
  onClear: () => void;
  hint?: string;
  accept?: string;
  disabled?: boolean;
  emptyText?: string;
}

/** Reusable image upload/preview/replace/remove control (logos, favicons, etc.). */
export function ImageUploadField({
  label,
  value,
  onUpload,
  onClear,
  hint,
  accept,
  disabled,
  emptyText = 'Click to upload',
}: ImageUploadFieldProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [fileSize, setFileSize] = useState<string>('');
  const [uploading, setUploading] = useState(false);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setFileSize(formatFileSize(file.size));
    setUploading(true);
    try {
      await onUpload(file);
    } finally {
      setUploading(false);
    }
  };

  const busy = disabled || uploading;

  return (
    <div className="space-y-1.5">
      <Label className="text-xs">{label}</Label>
      {value ? (
        <div className="flex items-center gap-3 p-2 border rounded-md bg-muted/30">
          <img src={value} alt={label} className="h-10 w-auto max-w-[80px] object-contain rounded" />
          <div className="flex-1 min-w-0">
            <p className="text-xs truncate text-muted-foreground">{value.split('/').pop()}</p>
            {fileSize && <p className="text-[10px] text-muted-foreground">{fileSize}</p>}
          </div>
          <div className="flex gap-1">
            <Button type="button" variant="ghost" size="sm" onClick={() => inputRef.current?.click()} disabled={busy}>
              {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
            </Button>
            <Button type="button" variant="ghost" size="sm" onClick={onClear} disabled={busy}>
              <X className="w-3.5 h-3.5" />
            </Button>
          </div>
        </div>
      ) : (
        <div
          className={`border-2 border-dashed rounded-md p-3 text-center transition-colors ${
            busy ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer hover:border-primary/50'
          }`}
          onClick={() => !busy && inputRef.current?.click()}
        >
          {uploading ? (
            <Loader2 className="w-5 h-5 mx-auto text-muted-foreground mb-1 animate-spin" />
          ) : (
            <Upload className="w-5 h-5 mx-auto text-muted-foreground mb-1" />
          )}
          <p className="text-xs text-muted-foreground">{uploading ? 'Uploading…' : emptyText}</p>
        </div>
      )}
      {hint && <p className="text-[10px] text-muted-foreground">{hint}</p>}
      <input
        ref={inputRef}
        type="file"
        accept={accept || 'image/jpeg,image/png,image/gif,image/webp,image/svg+xml,image/x-icon'}
        className="hidden"
        onChange={handleFileChange}
        disabled={disabled}
      />
    </div>
  );
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
