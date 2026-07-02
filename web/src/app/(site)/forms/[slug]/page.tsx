import type { Metadata } from "next";
import { notFound } from "next/navigation";
import PageHero from "@/components/PageHero";
import PublicForm, { type PublicFormField } from "@/components/PublicForm";
import { getOrgContext } from "@/lib/org";

export const dynamic = "force-dynamic";

async function loadForm(slug: string) {
  const ctx = await getOrgContext();
  if (!ctx.resolved || !ctx.branding.organizationId) return null;
  const { connectToDatabase, Form } = await import("@campus/shared");
  await connectToDatabase();
  const form: any = await Form.findOne({
    organizationId: ctx.branding.organizationId,
    slug: slug.toLowerCase(),
    status: "published",
  }).lean();
  return form || null;
}

export async function generateMetadata({
  params,
}: {
  params: { slug: string };
}): Promise<Metadata> {
  const form = await loadForm(params.slug);
  if (!form) return { title: "Form not found" };
  return {
    title: form.title,
    description: form.description || `${form.title} — submit your details online.`,
    robots: { index: false, follow: false },
  };
}

export default async function FormPage({
  params,
}: {
  params: { slug: string };
}) {
  const form = await loadForm(params.slug);
  if (!form) notFound();

  const fields: PublicFormField[] = (form.fields || [])
    .slice()
    .sort((a: any, b: any) => (a.order ?? 0) - (b.order ?? 0))
    .map((f: any) => ({
      key: f.key,
      label: f.label,
      type: f.type,
      required: !!f.required,
      placeholder: f.placeholder,
      helpText: f.helpText,
      options: f.options || [],
    }));

  return (
    <>
      <PageHero
        eyebrow={form.purpose === "vacancy" ? "Careers" : "Enquiry"}
        title={form.title}
        subtitle={form.description || "Please fill in the details below."}
      />
      <section className="section">
        <div className="container-page max-w-2xl">
          <div className="rounded-3xl border border-black/5 bg-white p-6 shadow-sm sm:p-8">
            {fields.length === 0 ? (
              <p className="text-ink/60">This form has no questions yet.</p>
            ) : (
              <PublicForm
                slug={form.slug}
                fields={fields}
                submitButtonText={form.submitButtonText || "Submit"}
                successMessage={
                  form.successMessage ||
                  "Thank you! Your response has been recorded."
                }
              />
            )}
          </div>
        </div>
      </section>
    </>
  );
}
