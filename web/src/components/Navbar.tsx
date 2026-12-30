"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import Logo from "./Logo";

const DEFAULT_LINKS = [
  { href: "/", label: "Home" },
  { href: "/about", label: "About" },
  { href: "/facilities", label: "Facilities" },
  { href: "/programs", label: "Programs" },
  { href: "/gallery", label: "Gallery" },
  { href: "/pay-fees", label: "Pay Fees" },
  { href: "/contact", label: "Contact" },
];

export default function Navbar({
  logo,
  schoolName,
  navItems,
  hiddenLinks = [],
}: {
  logo?: string | null;
  schoolName?: string;
  navItems?: { label: string; href: string; external?: boolean }[];
  /** Built-in pages the admin has hidden. */
  hiddenLinks?: string[];
}) {
  const links = (
    navItems && navItems.length > 0
      ? navItems.map((n) => ({ href: n.href, label: n.label, external: !!n.external }))
      : DEFAULT_LINKS.map((l) => ({ ...l, external: false }))
  ).filter((l) => !hiddenLinks.includes(l.href));
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll);
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  return (
    <header
      className={`sticky top-0 z-50 w-full transition ${
        scrolled
          ? "bg-white/95 shadow-sm backdrop-blur"
          : "bg-white/80 backdrop-blur"
      }`}
    >
      <nav className="container-page flex h-16 items-center justify-between md:h-20">
        <Logo src={logo} name={schoolName} />

        <ul className="hidden items-center gap-1 lg:flex">
          {links.map((link) => {
            const active =
              link.href === "/"
                ? pathname === "/"
                : pathname.startsWith(link.href);
            const cls = `rounded-full px-4 py-2 text-sm font-medium transition ${
              active
                ? "bg-brand/10 text-brand"
                : "text-ink/70 hover:bg-black/5 hover:text-ink"
            }`;
            return (
              <li key={link.href}>
                {link.external ? (
                  <a href={link.href} target="_blank" rel="noopener noreferrer" className={cls}>
                    {link.label}
                  </a>
                ) : (
                  <Link href={link.href} className={cls}>
                    {link.label}
                  </Link>
                )}
              </li>
            );
          })}
        </ul>

        <div className="hidden lg:block">
          <Link href="/contact" className="btn-primary">
            Enquire Now
          </Link>
        </div>

        <button
          type="button"
          aria-label="Toggle menu"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
          className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-black/10 lg:hidden"
        >
          <span className="sr-only">Menu</span>
          <div className="space-y-1.5">
            <span
              className={`block h-0.5 w-5 bg-ink transition ${
                open ? "translate-y-2 rotate-45" : ""
              }`}
            />
            <span
              className={`block h-0.5 w-5 bg-ink transition ${
                open ? "opacity-0" : ""
              }`}
            />
            <span
              className={`block h-0.5 w-5 bg-ink transition ${
                open ? "-translate-y-2 -rotate-45" : ""
              }`}
            />
          </div>
        </button>
      </nav>

      {open && (
        <div className="border-t border-black/5 bg-white lg:hidden">
          <ul className="container-page flex flex-col py-3">
            {links.map((link) => (
              <li key={link.href}>
                {link.external ? (
                  <a
                    href={link.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block rounded-lg px-3 py-2.5 text-sm font-medium text-ink/80 hover:bg-black/5"
                  >
                    {link.label}
                  </a>
                ) : (
                  <Link
                    href={link.href}
                    className="block rounded-lg px-3 py-2.5 text-sm font-medium text-ink/80 hover:bg-black/5"
                  >
                    {link.label}
                  </Link>
                )}
              </li>
            ))}
            <li className="mt-2 px-3">
              <Link href="/contact" className="btn-primary w-full">
                Enquire Now
              </Link>
            </li>
          </ul>
        </div>
      )}
    </header>
  );
}
