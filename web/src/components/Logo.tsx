import Image from "next/image";
import Link from "next/link";
import { usesBundledArtwork } from "@/lib/brand";

export default function Logo({
  variant = "dark",
  src,
  name,
}: {
  variant?: "dark" | "light";
  /** Org logo URL. When absent the school's name is shown instead. */
  src?: string | null;
  /** School name, shown when there is no logo. */
  name?: string;
}) {
  const label = name || "School";
  const fallback =
    variant === "dark" ? "/brand/logo-full.png" : "/brand/logo-full-white.png";
  const sizeClass =
    variant === "dark" ? "h-10 w-auto md:h-12" : "h-12 w-auto md:h-14";

  // When the org provides its own logo, render a plain <img> (unknown aspect
  // ratio); otherwise its name. The bundled asset is
  // Zenithia's own logo.
  if (src) {
    return (
      <Link href="/" className="flex items-center" aria-label={label}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt={label} className={sizeClass} />
      </Link>
    );
  }

  if (!usesBundledArtwork(label)) {
    return (
      <Link
        href="/"
        className={`font-display text-lg font-bold md:text-xl ${variant === "dark" ? "text-brand" : "text-white"}`}
      >
        {label}
      </Link>
    );
  }

  return (
    <Link href="/" className="flex items-center" aria-label={label}>
      <Image
        src={fallback}
        alt={label}
        width={520}
        height={210}
        className={sizeClass}
        priority={variant === "dark"}
      />
    </Link>
  );
}
