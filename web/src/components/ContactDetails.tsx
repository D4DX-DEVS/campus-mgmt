import type { SiteContent } from "@/lib/data";

/** The school's address, phone, email, WhatsApp and map. */
export function ContactDetailsList({ s }: { s: SiteContent }) {
  const details = [
    { icon: "📍", label: "Address", value: s.address },
    { icon: "📞", label: "Phone", value: s.phone, href: s.phone ? `tel:${s.phone}` : undefined },
    { icon: "✉️", label: "Email", value: s.email, href: s.email ? `mailto:${s.email}` : undefined },
    { icon: "💬", label: "WhatsApp", value: s.whatsapp, href: s.whatsapp ? `https://wa.me/${s.whatsapp.replace(/[^0-9]/g, "")}` : undefined },
  ].filter((d) => d.value);

  return (
    <>
      <div className="mt-8 space-y-4">
        {details.length === 0 ? (
          <p className="text-ink/60">
            Contact details will be available here soon.
          </p>
        ) : (
          details.map((d) => (
            <div key={d.label} className="flex items-start gap-4 rounded-2xl border border-black/5 bg-white p-5 shadow-sm">
              <span className="text-2xl">{d.icon}</span>
              <div>
                <div className="text-xs font-semibold uppercase tracking-wide text-ink/50">
                  {d.label}
                </div>
                {d.href ? (
                  <a href={d.href} className="font-medium text-ink hover:text-brand">
                    {d.value}
                  </a>
                ) : (
                  <div className="font-medium text-ink">{d.value}</div>
                )}
              </div>
            </div>
          ))
        )}
      </div>

      {s.mapEmbed && (
        <div className="mt-8 overflow-hidden rounded-2xl border border-black/5">
          <div
            className="aspect-video w-full [&>iframe]:h-full [&>iframe]:w-full"
            // mapEmbed is admin-controlled; only paste trusted Google Maps embed code.
            dangerouslySetInnerHTML={{ __html: s.mapEmbed }}
          />
        </div>
      )}
    </>
  );
}

/** The "Contact / Map" block an admin can add to any page. */
export default function ContactDetails({ s }: { s: SiteContent }) {
  return (
    <section className="section">
      <div className="container-page max-w-3xl">
        <h2 className="h-title text-center">Get in touch</h2>
        <ContactDetailsList s={s} />
      </div>
    </section>
  );
}
