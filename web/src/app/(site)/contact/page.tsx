import type { Metadata } from "next";
import PageHero from "@/components/PageHero";
import SystemPage from "@/components/SystemPage";
import { ContactDetailsList } from "@/components/ContactDetails";
import ContactForm from "@/components/ContactForm";
import { getSiteSettings } from "@/lib/data";

export async function generateMetadata(): Promise<Metadata> {
  const { schoolName } = await getSiteSettings();
  return {
    title: "Contact Us",
    description:
      `Get in touch with ${schoolName} for admissions, campus visits and enquiries. Find our address, phone, email and WhatsApp details.`,
    alternates: { canonical: "/contact" },
    openGraph: {
      title: `Contact ${schoolName}`,
      description:
        "Reach out for admissions, campus visits or any enquiry. We would love to hear from you.",
      url: "/contact",
      type: "website",
    },
  };
}

export default async function ContactPage() {
  const s = await getSiteSettings();

  return (
    <SystemPage slug="contact">
      <PageHero
        eyebrow="Contact"
        title="Get in touch with us"
        subtitle="We would love to hear from you. Reach out for admissions, visits or any enquiry."
      />

      <section className="section">
        <div className="container-page grid gap-12 lg:grid-cols-2">
          <div>
            <span className="eyebrow">Reach us</span>
            <h2 className="mt-3 h-title">We&apos;re here to help</h2>

            <ContactDetailsList s={s} />
          </div>

          <div className="rounded-3xl border border-black/5 bg-white p-6 shadow-sm md:p-8">
            <h3 className="font-display text-xl font-bold text-ink">
              Send us a message
            </h3>
            <p className="mt-1 text-sm text-ink/60">
              Fill in the form and our team will respond soon.
            </p>
            <div className="mt-6">
              <ContactForm />
            </div>
          </div>
        </div>
      </section>
    </SystemPage>
  );
}
