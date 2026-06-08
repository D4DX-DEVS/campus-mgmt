import { useState, useEffect } from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { staffService } from '@/services/staffService';

interface StaffPickerProps {
  value: string;
  onChange: (id: string, name: string) => void;
  label?: string;
}

/** Lightweight searchable staff selector (mirrors StudentPicker). */
export default function StaffPicker({ value, onChange, label = 'Staff' }: StaffPickerProps) {
  const [search, setSearch] = useState('');
  const [results, setResults] = useState<any[]>([]);
  const [selectedName, setSelectedName] = useState('');

  useEffect(() => {
    if (search.length < 2) {
      setResults([]);
      return;
    }
    let active = true;
    staffService
      .getStaff({ search, limit: 15 } as any)
      .then((r: any) => {
        if (active) setResults(r?.data || []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [search]);

  return (
    <div className="space-y-1">
      <Label>{label}</Label>
      {value && selectedName ? (
        <div className="flex items-center justify-between rounded-md border px-3 py-2 text-sm">
          <span>{selectedName}</span>
          <button
            type="button"
            className="text-xs text-muted-foreground hover:text-foreground"
            onClick={() => {
              onChange('', '');
              setSelectedName('');
              setSearch('');
            }}
          >
            Change
          </button>
        </div>
      ) : (
        <div className="relative">
          <Input
            placeholder="Search staff by name…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          {results.length > 0 && (
            <div className="absolute z-50 mt-1 max-h-56 w-full overflow-auto rounded-md border bg-popover shadow-md">
              {results.map((s) => (
                <button
                  key={s._id}
                  type="button"
                  className="block w-full px-3 py-2 text-left text-sm hover:bg-accent"
                  onClick={() => {
                    onChange(s._id, s.name);
                    setSelectedName(`${s.name}${s.designation ? ` · ${s.designation}` : ''}`);
                    setResults([]);
                    setSearch('');
                  }}
                >
                  {s.name}
                  {s.designation ? <span className="text-muted-foreground"> · {s.designation}</span> : null}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
