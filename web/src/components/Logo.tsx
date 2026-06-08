import Image from "next/image";
import Link from "next/link";

export default function Logo({
  variant = "dark",
  src,
  name,
}: {
  variant?: "dark" | "light";
  /** Org logo URL. Falls back to the bundled brand asset when absent. */
  src?: string | null;
  /** School name, used for the alt text. */
  name?: string;
}) {
  const label = name || "School";
  const fallback =
    variant === "dark" ? "/brand/logo-full.png" : "/brand/logo-full-white.png";
  const sizeClass =
    variant === "dark" ? "h-10 w-auto md:h-12" : "h-12 w-auto md:h-14";

  // When the org provides its own logo, render a plain <img> (unknown aspect
  // ratio); otherwise use the bundled brand asset via next/image.
  if (src) {
    return (
      <Link href="/" className="flex items-center" aria-label={label}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt={label} className={sizeClass} />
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
