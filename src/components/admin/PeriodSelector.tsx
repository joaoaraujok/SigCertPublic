"use client";

import React, { useMemo } from "react";
import { Select } from "@/components/ui/primitives";
import {
  formatPeriodLabel,
  getYearOptions,
  isValidPeriodRange,
  MONTHS_PT_BR,
  type PeriodRange,
} from "@/lib/period";

export function PeriodSelector({
  value,
  onChange,
}: {
  value: PeriodRange;
  onChange: (next: PeriodRange) => void;
}) {
  const years = useMemo(() => getYearOptions(), []);

  const isSingleMonth =
    value.startMonth === value.endMonth && value.startYear === value.endYear;

  const isValid = isValidPeriodRange(
    value.startMonth,
    value.startYear,
    value.endMonth,
    value.endYear,
  );

  const previewLabel = useMemo(
    () => (isValid ? formatPeriodLabel(value) : "Período inválido (término anterior ao início)"),
    [isValid, value],
  );

  function handleStartChange(patch: Partial<Pick<PeriodRange, "startMonth" | "startYear">>) {
    const nextStartMonth = patch.startMonth ?? value.startMonth;
    const nextStartYear = patch.startYear ?? value.startYear;

    if (isSingleMonth) {
      onChange({
        startMonth: nextStartMonth,
        startYear: nextStartYear,
        endMonth: nextStartMonth,
        endYear: nextStartYear,
      });
      return;
    }

    onChange({
      ...value,
      startMonth: nextStartMonth,
      startYear: nextStartYear,
    });
  }

  function handleToggleSingleMonth(checked: boolean) {
    if (checked) {
      onChange({
        ...value,
        endMonth: value.startMonth,
        endYear: value.startYear,
      });
    } else {
      const nextEndMonth = value.startMonth === 12 ? 1 : value.startMonth + 1;
      const nextEndYear =
        value.startMonth === 12 ? value.startYear + 1 : value.startYear;
      onChange({
        ...value,
        endMonth: nextEndMonth,
        endYear: nextEndYear,
      });
    }
  }

  return (
    <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/70 p-3 sm:p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-medium text-slate-700">
          Período de Realização (Mês e Ano)
        </span>
        <label className="inline-flex items-center gap-1.5 py-1 text-xs text-slate-700 cursor-pointer">
          <input
            type="checkbox"
            checked={isSingleMonth}
            onChange={(e) => handleToggleSingleMonth(e.target.checked)}
          />
          Mês único
        </label>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="space-y-1">
          <span className="block text-[11px] font-medium text-slate-600">
            Início
          </span>
          <div className="grid grid-cols-2 gap-2">
            <Select
              aria-label="Mês inicial"
              className="px-2 sm:px-3"
              value={value.startMonth}
              onChange={(e) =>
                handleStartChange({
                  startMonth: Number.parseInt(e.target.value, 10),
                })
              }
            >
              {MONTHS_PT_BR.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </Select>
            <Select
              aria-label="Ano inicial"
              className="px-2 sm:px-3"
              value={value.startYear}
              onChange={(e) =>
                handleStartChange({
                  startYear: Number.parseInt(e.target.value, 10),
                })
              }
            >
              {years.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </Select>
          </div>
        </div>

        <div className="space-y-1">
          <span className="block text-[11px] font-medium text-slate-600">
            Término
          </span>
          <div className="grid grid-cols-2 gap-2">
            <Select
              aria-label="Mês final"
              className="px-2 sm:px-3"
              disabled={isSingleMonth}
              value={value.endMonth}
              onChange={(e) =>
                onChange({
                  ...value,
                  endMonth: Number.parseInt(e.target.value, 10),
                })
              }
            >
              {MONTHS_PT_BR.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </Select>
            <Select
              aria-label="Ano final"
              className="px-2 sm:px-3"
              disabled={isSingleMonth}
              value={value.endYear}
              onChange={(e) =>
                onChange({
                  ...value,
                  endYear: Number.parseInt(e.target.value, 10),
                })
              }
            >
              {years.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </Select>
          </div>
        </div>
      </div>

      <p
        className={`text-xs ${
          isValid ? "text-slate-600" : "text-red-600 font-medium"
        }`}
      >
        Texto no certificado: <strong>{previewLabel}</strong>
      </p>
    </div>
  );
}
