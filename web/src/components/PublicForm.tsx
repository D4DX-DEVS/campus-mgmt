"use client";

import { useState } from "react";

export interface PublicFormFieldOption {
  label: string;
  value: string;
}
export interface PublicFormField {
  key: string;
  label: string;
  type: string;
  required: boolean;
  placeholder?: string;
  helpText?: string;
  options?: PublicFormFieldOption[];
}

export default function PublicForm({
  slug,
  fields,
  submitButtonText,
  successMessage,
}: {
  slug: string;
  fields: PublicFormField[];
  submitButtonText: string;
  successMessage: string;
}) {
  const [status, setStatus] = useState<"idle" | "loading" | "ok" | "error">("idle");
  const [error, setError] = useState("");
  const [values, setValues] = useState<Record<string, string | string[]>>({});

  function setValue(key: string, value: string | string[]) {
    setValues((prev) => ({ ...prev, [key]: value }));
  }

  function toggleCheckbox(key: string, optionValue: string, checked: boolean) {
    setValues((prev) => {
      const current = Array.isArray(prev[key]) ? (prev[key] as string[]) : [];
      const next = checked
        ? [...current, optionValue]
        : current.filter((v) => v !== optionValue);
      return { ...prev, [key]: next };
    });
  }

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setStatus("loading");
    setError("");
    try {
      const res = await fetch(`/api/forms/${slug}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ data: values }),
      });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        throw new Error(j.error || "Something went wrong");
      }
      setStatus("ok");
    } catch (err) {
      setStatus("error");
      setError(err instanceof Error ? err.message : "Something went wrong");
    }
  }

  if (status === "ok") {
    return (
      <div className="rounded-2xl border border-green-200 bg-green-50 p-8 text-center">
        <div className="text-4xl">✅</div>
        <h3 className="mt-3 font-display text-xl font-bold text-ink">Thank you!</h3>
        <p className="mt-2 text-sm text-ink/65">{successMessage}</p>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-5">
      {fields.map((f) => {
        if (f.type === "heading") {
          return (
            <h3 key={f.key} className="font-display text-lg font-bold text-ink pt-2">
              {f.label}
            </h3>
          );
        }
        if (f.type === "paragraph") {
          return (
            <p key={f.key} className="text-sm text-ink/65">
              {f.label}
            </p>
          );
        }

        const labelEl = (
          <label className="label" htmlFor={f.key}>
            {f.label} {f.required ? "*" : ""}
          </label>
        );
        const help = f.helpText ? (
          <p className="mt-1 text-xs text-ink/50">{f.helpText}</p>
        ) : null;

        if (f.type === "textarea") {
          return (
            <div key={f.key}>
              {labelEl}
              <textarea
                id={f.key}
                required={f.required}
                rows={4}
                className="input"
                placeholder={f.placeholder || ""}
                value={(values[f.key] as string) || ""}
                onChange={(e) => setValue(f.key, e.target.value)}
              />
              {help}
            </div>
          );
        }

        if (f.type === "select") {
          return (
            <div key={f.key}>
              {labelEl}
              <select
                id={f.key}
                required={f.required}
                className="input"
                value={(values[f.key] as string) || ""}
                onChange={(e) => setValue(f.key, e.target.value)}
              >
                <option value="">{f.placeholder || "Select…"}</option>
                {(f.options || []).map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
              {help}
            </div>
          );
        }

        if (f.type === "radio") {
          return (
            <div key={f.key}>
              <span className="label">
                {f.label} {f.required ? "*" : ""}
              </span>
              <div className="mt-2 space-y-2">
                {(f.options || []).map((o) => (
                  <label key={o.value} className="flex items-center gap-2 text-sm text-ink/80">
                    <input
                      type="radio"
                      name={f.key}
                      value={o.value}
                      required={f.required}
                      checked={values[f.key] === o.value}
                      onChange={() => setValue(f.key, o.value)}
                    />
                    {o.label}
                  </label>
                ))}
              </div>
              {help}
            </div>
          );
        }

        if (f.type === "checkbox") {
          const current = Array.isArray(values[f.key]) ? (values[f.key] as string[]) : [];
          return (
            <div key={f.key}>
              <span className="label">
                {f.label} {f.required ? "*" : ""}
              </span>
              <div className="mt-2 space-y-2">
                {(f.options || []).map((o) => (
                  <label key={o.value} className="flex items-center gap-2 text-sm text-ink/80">
                    <input
                      type="checkbox"
                      value={o.value}
                      checked={current.includes(o.value)}
                      onChange={(e) => toggleCheckbox(f.key, o.value, e.target.checked)}
                    />
                    {o.label}
                  </label>
                ))}
              </div>
              {help}
            </div>
          );
        }

        const inputType =
          f.type === "email" ? "email" :
          f.type === "phone" ? "tel" :
          f.type === "number" ? "number" :
          f.type === "date" ? "date" : "text";

        return (
          <div key={f.key}>
            {labelEl}
            <input
              id={f.key}
              type={inputType}
              required={f.required}
              className="input"
              placeholder={f.placeholder || ""}
              value={(values[f.key] as string) || ""}
              onChange={(e) => setValue(f.key, e.target.value)}
            />
            {help}
          </div>
        );
      })}

      {status === "error" && <p className="text-sm text-red-600">{error}</p>}

      <button type="submit" disabled={status === "loading"} className="btn-primary w-full sm:w-auto">
        {status === "loading" ? "Submitting…" : submitButtonText || "Submit"}
      </button>
    </form>
  );
}
