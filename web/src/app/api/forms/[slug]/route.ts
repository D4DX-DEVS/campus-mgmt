import { NextResponse } from "next/server";
import { getOrgContext } from "@/lib/org";

/**
 * Public submission endpoint for a custom Form. Resolves the organization from
 * the request Host, validates answers against the published form's fields, and
 * stores a FormResponse in Mongo (same collection the Campus admin reads).
 */
export async function POST(
  req: Request,
  { params }: { params: { slug: string } },
) {
  try {
    const slug = String(params.slug || "").toLowerCase();
    const body = await req.json().catch(() => ({}));
    const answers = (body && typeof body.data === "object" && body.data) || {};

    const ctx = await getOrgContext();
    if (!ctx.resolved || !ctx.branding.organizationId) {
      return NextResponse.json(
        { error: "This form is not available. Please try again later." },
        { status: 503 },
      );
    }

    const { Form, FormResponse } = await import("@campus/shared");
    const form: any = await Form.findOne({
      organizationId: ctx.branding.organizationId,
      slug,
      status: "published",
    }).lean();

    if (!form) {
      return NextResponse.json({ error: "Form not found." }, { status: 404 });
    }

    // Validate required fields + build a clean answer map keyed by field label.
    const clean: Record<string, unknown> = {};
    const answerByKey: Record<string, unknown> = {};
    for (const f of form.fields || []) {
      if (f.type === "heading" || f.type === "paragraph") continue;
      const raw = answers[f.key];
      const isEmpty =
        raw === undefined ||
        raw === null ||
        (typeof raw === "string" && raw.trim() === "") ||
        (Array.isArray(raw) && raw.length === 0);
      if (f.required && isEmpty) {
        return NextResponse.json(
          { error: `Please complete: ${f.label}` },
          { status: 400 },
        );
      }
      if (!isEmpty) {
        const answer = Array.isArray(raw)
          ? raw.map((v) => String(v)).slice(0, 50)
          : String(raw).slice(0, 5000);
        // Two questions can have the same label (e.g. "Name"); keep both answers
        let label = f.label;
        for (let n = 2; label in clean; n++) label = `${f.label} (${n})`;
        clean[label] = answer;
        answerByKey[f.key] = answer;
      }
    }

    // Best-effort extraction of contact basics for quick triage in the admin.
    const findByHint = (...hints: string[]): string => {
      for (const f of form.fields || []) {
        const lbl = String(f.label || "").toLowerCase();
        const key = String(f.key || "").toLowerCase();
        if (hints.some((h) => lbl.includes(h) || key.includes(h))) {
          const v = answerByKey[f.key];
          if (typeof v === "string" && v) return v;
        }
      }
      return "";
    };

    await FormResponse.create({
      organizationId: ctx.branding.organizationId,
      branchId: form.branchId || null,
      formId: form._id,
      formTitle: form.title,
      purpose: form.purpose || "enquiry",
      data: clean,
      name: findByHint("name", "applicant", "student").slice(0, 200),
      email: findByHint("email").slice(0, 200),
      phone: findByHint("phone", "mobile", "contact", "whatsapp").slice(0, 50),
      status: "new",
      source: "website_form",
      submittedAt: new Date(),
    });

    return NextResponse.json({
      ok: true,
      message:
        form.successMessage || "Thank you! Your response has been recorded.",
    });
  } catch {
    return NextResponse.json(
      { error: "Could not submit the form. Please try again later." },
      { status: 500 },
    );
  }
}
