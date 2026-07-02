import { useMemo } from "react";
import { type StaffDTO } from "@/lib/actions";
import { useSignatories } from "@/hooks/useMakerData";

/**
 * Reusable "pick a saved signatory" dropdown. The signatory list is cached
 * via react-query so navigating between maker tools doesn't refetch, and
 * calls onPick with the chosen entry (name + designation + signature) so the
 * host tool can fill its signature fields. Optionally filtered by category.
 */
export default function SignatoryPicker({
  label = "Use saved signatory",
  category,
  onPick,
}: {
  label?: string;
  category?: string;
  onPick: (staff: StaffDTO) => void;
}) {
  const { data: staff = [], isSuccess: loaded } = useSignatories();

  const items = useMemo(
    () => (category ? staff.filter((s) => s.category === category) : staff),
    [staff, category],
  );

  if (loaded && items.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-brand/30 bg-brand/5 px-3 py-2 text-xs text-ink/55">
        No signatories saved.{" "}
        <a href="/signatories" className="font-semibold text-brand hover:underline">
          Add them
        </a>{" "}
        to reuse here.
      </div>
    );
  }

  return (
    <select
      defaultValue=""
      onChange={(e) => {
        const s = staff.find((x) => x.id === e.target.value);
        if (s) onPick(s);
        e.target.value = "";
      }}
      className="w-full rounded-lg border border-brand/30 bg-brand/5 px-3 py-2 text-sm text-brand outline-none focus:border-brand focus:ring-2 focus:ring-brand/20"
    >
      <option value="">{label}…</option>
      {items.map((s) => (
        <option key={s.id} value={s.id}>
          {s.name}
          {s.designation ? ` — ${s.designation}` : ""}
        </option>
      ))}
    </select>
  );
}
