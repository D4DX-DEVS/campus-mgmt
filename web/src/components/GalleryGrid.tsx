"use client";

import { useState } from "react";
import Image from "next/image";

type Item = {
  id: string;
  title: string;
  category: string;
  imageUrl: string;
};

type GalleryLayout = "design1" | "design2" | "design3" | "design4";

// Container + per-tile classes for each layout. design2 keeps the masonry
// (variable-height) flow; the others are fixed-aspect grids.
const LAYOUTS: Record<
  GalleryLayout,
  { wrap: string; tile: string; aspect: string | null }
> = {
  design1: { wrap: "grid grid-cols-2 gap-3 md:grid-cols-4", tile: "", aspect: "aspect-square" },
  design2: { wrap: "columns-2 gap-4 md:columns-3 lg:columns-4 [&>*]:mb-4", tile: "", aspect: null },
  design3: { wrap: "grid grid-cols-1 gap-4 sm:grid-cols-2", tile: "", aspect: "aspect-[16/10]" },
  design4: { wrap: "grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6", tile: "", aspect: "aspect-square" },
};

export default function GalleryGrid({
  items,
  layout = "design2",
}: {
  items: Item[];
  layout?: GalleryLayout;
}) {
  const [lightbox, setLightbox] = useState<Item | null>(null);
  const cfg = LAYOUTS[layout] ?? LAYOUTS.design2;

  if (items.length === 0) {
    return (
      <p className="text-center text-ink/60">
        Photos will be added soon. Please check back later.
      </p>
    );
  }

  return (
    <div>
      <div className={cfg.wrap}>
        {items.map((item) => (
          <button
            key={item.id}
            onClick={() => setLightbox(item)}
            className={`group relative block w-full overflow-hidden rounded-2xl ${cfg.aspect ?? ""}`}
          >
            {cfg.aspect ? (
              <Image
                src={item.imageUrl}
                alt={item.title || "Gallery image"}
                fill
                className="object-cover transition duration-500 group-hover:scale-105"
                sizes="(max-width: 768px) 50vw, 25vw"
              />
            ) : (
              <Image
                src={item.imageUrl}
                alt={item.title || "Gallery image"}
                width={600}
                height={600}
                className="h-auto w-full object-cover transition duration-500 group-hover:scale-105"
                sizes="(max-width: 768px) 50vw, 25vw"
              />
            )}
            {item.title && (
              <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent p-3 text-left text-xs font-medium text-white opacity-0 transition group-hover:opacity-100">
                {item.title}
              </span>
            )}
          </button>
        ))}
      </div>

      {lightbox && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/85 p-4"
          onClick={() => setLightbox(null)}
        >
          <button
            className="absolute right-5 top-5 flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-2xl text-white hover:bg-white/20"
            onClick={() => setLightbox(null)}
            aria-label="Close"
          >
            ×
          </button>
          <div
            className="relative max-h-[85vh] max-w-4xl"
            onClick={(e) => e.stopPropagation()}
          >
            <Image
              src={lightbox.imageUrl}
              alt={lightbox.title || "Gallery image"}
              width={1200}
              height={900}
              className="max-h-[85vh] w-auto rounded-xl object-contain"
            />
            {lightbox.title && (
              <p className="mt-3 text-center text-sm text-white/80">
                {lightbox.title}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
