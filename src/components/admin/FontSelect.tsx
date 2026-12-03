"use client";

import React, { useEffect } from "react";
import { loadAllCertificateFonts, loadCertificateFont } from "@/components/admin/CertificateFontsLoader";
import {
  FONT_CATALOG,
  FONT_CATEGORY_LABELS,
  getFontCssFamily,
  type FontCategory,
  type FontFamilyOption,
} from "@/lib/fonts-catalog";
import { cn } from "@/lib/utils";

const CATEGORIES: FontCategory[] = ["cursive", "serif", "sans"];

export function FontSelect({
  value,
  onChange,
  className,
  id,
}: {
  value: FontFamilyOption;
  onChange: (value: FontFamilyOption) => void;
  className?: string;
  id?: string;
}) {
  useEffect(() => {
    void loadCertificateFont(value);
  }, [value]);

  return (
    <div className="space-y-1.5 min-w-0">
      <select
        id={id}
        value={value}
        onFocus={() => void loadAllCertificateFonts()}
        onMouseDown={() => void loadAllCertificateFonts()}
        onChange={(e) => onChange(e.target.value as FontFamilyOption)}
        style={{ fontFamily: getFontCssFamily(value) }}
        className={cn(
          "flex h-11 sm:h-10 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base sm:text-sm text-slate-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20",
          className,
        )}
      >
        {CATEGORIES.map((category) => (
          <optgroup key={category} label={FONT_CATEGORY_LABELS[category]}>
            {FONT_CATALOG.filter((f) => f.category === category).map((font) => (
              <option
                key={font.family}
                value={font.family}
                style={{ fontFamily: getFontCssFamily(font.family) }}
              >
                {font.family}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
      <div
        className="max-w-full rounded border border-slate-200 bg-slate-50 px-2.5 py-1 text-sm text-slate-700 truncate"
        style={{ fontFamily: getFontCssFamily(value) }}
        title="Pré-visualização da fonte selecionada"
      >
        Amostra: Maria Clara Oliveira — {value}
      </div>
    </div>
  );
}
