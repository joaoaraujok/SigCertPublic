"use client";

import { useEffect } from "react";
import type { FontFamilyOption } from "@/lib/fonts-catalog";

const FONT_LOADERS: Record<FontFamilyOption, () => Promise<unknown>> = {
  "Alex Brush": () => import("@fontsource/alex-brush/400.css"),
  "Pinyon Script": () => import("@fontsource/pinyon-script/400.css"),
  "Dancing Script": () =>
    Promise.all([
      import("@fontsource/dancing-script/400.css"),
      import("@fontsource/dancing-script/700.css"),
    ]),
  "Great Vibes": () => import("@fontsource/great-vibes/400.css"),
  Allura: () => import("@fontsource/allura/400.css"),
  Sacramento: () => import("@fontsource/sacramento/400.css"),
  Parisienne: () => import("@fontsource/parisienne/400.css"),
  Tangerine: () =>
    Promise.all([
      import("@fontsource/tangerine/400.css"),
      import("@fontsource/tangerine/700.css"),
    ]),
  Satisfy: () => import("@fontsource/satisfy/400.css"),
  "Playfair Display": () =>
    Promise.all([
      import("@fontsource/playfair-display/400.css"),
      import("@fontsource/playfair-display/700.css"),
    ]),
  Cinzel: () =>
    Promise.all([
      import("@fontsource/cinzel/400.css"),
      import("@fontsource/cinzel/700.css"),
    ]),
  Merriweather: () =>
    Promise.all([
      import("@fontsource/merriweather/400.css"),
      import("@fontsource/merriweather/700.css"),
    ]),
  Lora: () =>
    Promise.all([
      import("@fontsource/lora/400.css"),
      import("@fontsource/lora/700.css"),
    ]),
  "EB Garamond": () =>
    Promise.all([
      import("@fontsource/eb-garamond/400.css"),
      import("@fontsource/eb-garamond/700.css"),
    ]),
  "Libre Baskerville": () =>
    Promise.all([
      import("@fontsource/libre-baskerville/400.css"),
      import("@fontsource/libre-baskerville/700.css"),
    ]),
  Inter: () =>
    Promise.all([
      import("@fontsource/inter/400.css"),
      import("@fontsource/inter/700.css"),
    ]),
  Montserrat: () =>
    Promise.all([
      import("@fontsource/montserrat/400.css"),
      import("@fontsource/montserrat/700.css"),
    ]),
  Poppins: () =>
    Promise.all([
      import("@fontsource/poppins/400.css"),
      import("@fontsource/poppins/700.css"),
    ]),
  Roboto: () =>
    Promise.all([
      import("@fontsource/roboto/400.css"),
      import("@fontsource/roboto/700.css"),
    ]),
  "Open Sans": () =>
    Promise.all([
      import("@fontsource/open-sans/400.css"),
      import("@fontsource/open-sans/700.css"),
    ]),
  Lato: () =>
    Promise.all([
      import("@fontsource/lato/400.css"),
      import("@fontsource/lato/700.css"),
    ]),
  Raleway: () =>
    Promise.all([
      import("@fontsource/raleway/400.css"),
      import("@fontsource/raleway/700.css"),
    ]),
  Oswald: () =>
    Promise.all([
      import("@fontsource/oswald/400.css"),
      import("@fontsource/oswald/700.css"),
    ]),
};

const loadedFonts = new Set<FontFamilyOption>();
let allLoaded = false;

export async function loadCertificateFont(
  family: FontFamilyOption,
): Promise<void> {
  if (loadedFonts.has(family)) return;
  loadedFonts.add(family);
  const loader = FONT_LOADERS[family];
  if (loader) {
    await loader().catch(() => {
      loadedFonts.delete(family);
    });
  }
}

export async function loadAllCertificateFonts(): Promise<void> {
  if (allLoaded) return;
  allLoaded = true;
  await Promise.all(
    (Object.keys(FONT_LOADERS) as FontFamilyOption[]).map((family) =>
      loadCertificateFont(family),
    ),
  );
}

export function CertificateFontsLoader({
  families,
}: {
  families?: FontFamilyOption[];
}) {
  useEffect(() => {
    if (!families || families.length === 0) return;
    for (const family of families) {
      void loadCertificateFont(family);
    }
  }, [families]);

  return null;
}
