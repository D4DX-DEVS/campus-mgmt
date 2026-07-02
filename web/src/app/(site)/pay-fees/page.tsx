import type { Metadata } from "next";
import PageHero from "@/components/PageHero";
import PayFeesClient from "@/components/PayFeesClient";

export const metadata: Metadata = {
  title: "Pay Fees Online",
  description:
    "Pay school fees online securely. Look up pending fees using the admission number and complete payment in minutes.",
  alternates: { canonical: "/pay-fees" },
  robots: { index: false },
};

export default function PayFeesPage() {
  return (
    <>
      <PageHero
        eyebrow="Payments"
        title="Pay fees online"
        subtitle="Securely pay pending school fees from anywhere. All you need is the admission number and date of birth."
      />

      <section className="section">
        <div className="container-page">
          <PayFeesClient />

          <div className="mx-auto mt-12 grid max-w-2xl gap-4 sm:grid-cols-3">
            {[
              { icon: "🔒", title: "Secure", text: "Payments are processed by Razorpay with bank-grade encryption." },
              { icon: "🧾", title: "Instant Receipt", text: "A digital receipt is generated immediately after payment." },
              { icon: "📲", title: "Notified", text: "Guardians receive a confirmation by email or WhatsApp." },
            ].map((f) => (
              <div key={f.title} className="rounded-2xl border border-black/5 bg-white p-5 text-center shadow-sm">
                <div className="text-2xl">{f.icon}</div>
                <div className="mt-2 text-sm font-semibold text-ink">{f.title}</div>
                <p className="mt-1 text-xs text-ink/55">{f.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
