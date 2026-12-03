"use client";

import React, { use, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Rnd } from "react-rnd";
import {
  AlignHorizontalJustifyCenter,
  AlignVerticalJustifyCenter,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Eye,
  FileDown,
  Grid,
  Image as ImageIcon,
  Minus,
  Plus,
  Save,
  Upload,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { CertificateFontsLoader } from "@/components/admin/CertificateFontsLoader";
import { FontSelect } from "@/components/admin/FontSelect";
import {
  Alert,
  Badge,
  Button,
  Card,
  Input,
  Select,
} from "@/components/ui/primitives";
import { getFontCssFamily } from "@/lib/fonts-catalog";
import { groupSyllabusItems, type SyllabusItemInput } from "@/lib/syllabus";
import {
  BOX_CONSTRAINTS,
  clampBoxCoordinates,
  DEFAULT_LAYOUT_CONFIG,
  interpolateCertificationText,
  LayoutConfigSchema,
  type BoxKey,
  type FontFamilyOption,
  type LayoutConfig,
  type SyllabusTableBoxConfig,
  type TextAlignOption,
} from "@/lib/template-layout";

interface TemplateApiResponse {
  module: {
    id: string;
    code: string;
    name: string;
    periodLabel: string;
    workloadHours: number;
    validationPrefix: string;
    validationYear: number;
    syllabusItems: SyllabusItemInput[];
  };
  template: {
    id: string | null;
    frontImageKey: string;
    backImageKey: string;
    frontImageUrl: string;
    backImageUrl: string;
    layoutConfig: LayoutConfig;
  };
}

const VARIABLES = [
  "{{nome}}",
  "{{cpf}}",
  "{{curso}}",
  "{{periodo}}",
  "{{carga_horaria}}",
];

const ZOOM_LEVELS = [75, 100, 125, 150, 200] as const;

type SyllabusTab = "cells" | "header" | "body" | "footer";

function snapValue(val: number, step: number): number {
  if (step <= 0.1) return Number(val.toFixed(1));
  return Number((Math.round(val / step) * step).toFixed(2));
}

export default function CertificateVisualEditorPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testingPdf, setTestingPdf] = useState(false);
  const [uploadingSide, setUploadingSide] = useState<"front" | "back" | null>(
    null,
  );
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [side, setSide] = useState<"front" | "back">("front");
  const [selectedBox, setSelectedBox] = useState<BoxKey>("participantName");
  const [syllabusTab, setSyllabusTab] = useState<SyllabusTab>("cells");

  // Controles de precisão no canvas
  const [zoom, setZoom] = useState<number>(100);
  const [showGuides, setShowGuides] = useState<boolean>(true);
  const [snapStep, setSnapStep] = useState<number>(0.1);
  const [previewName, setPreviewName] = useState<string>("Maria Clara Oliveira");

  const [moduleData, setModuleData] =
    useState<TemplateApiResponse["module"] | null>(null);
  const [frontImageKey, setFrontImageKey] = useState("");
  const [backImageKey, setBackImageKey] = useState("");
  const [frontImageUrl, setFrontImageUrl] = useState("");
  const [backImageUrl, setBackImageUrl] = useState("");
  const [layout, setLayout] = useState<LayoutConfig>(DEFAULT_LAYOUT_CONFIG);

  const usedFontFamilies = useMemo<FontFamilyOption[]>(() => {
    const list: FontFamilyOption[] = [
      layout.front.courseName.fontFamily,
      layout.front.participantName.fontFamily,
      layout.front.certificationText.fontFamily,
      layout.back.syllabusTable.headerFontFamily,
      layout.back.syllabusTable.bodyFontFamily,
      layout.back.syllabusTable.footerFontFamily,
      layout.back.validationCode.fontFamily,
    ];
    return Array.from(new Set(list));
  }, [layout]);

  const canvasRef = useRef<HTMLDivElement | null>(null);
  const [canvasSize, setCanvasSize] = useState({ width: 840, height: 594 });

  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = entry.contentRect.width;
        const h = entry.contentRect.height;
        if (w > 0 && h > 0) {
          setCanvasSize({ width: w, height: h });
        }
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [loading, side, zoom]);

  const loadTemplate = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/modules/${id}/template`);
      const json = (await res.json()) as TemplateApiResponse & {
        error?: string;
      };
      if (!res.ok) {
        setError(json.error || "Erro ao carregar editor.");
        return;
      }
      setModuleData(json.module);
      setFrontImageKey(json.template.frontImageKey);
      setBackImageKey(json.template.backImageKey);
      setFrontImageUrl(json.template.frontImageUrl);
      setBackImageUrl(json.template.backImageUrl);
      const parsed = LayoutConfigSchema.safeParse(json.template.layoutConfig);
      setLayout(parsed.success ? parsed.data : DEFAULT_LAYOUT_CONFIG);
    } catch {
      setError("Falha de conexão ao carregar editor.");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void loadTemplate();
  }, [loadTemplate]);

  const updateBoxGeometry = useCallback(
    (
      boxKey: BoxKey,
      coords: { x: number; y: number; width: number; height: number },
    ) => {
      const clamped = clampBoxCoordinates(boxKey, coords);
      setLayout((prev) => {
        if (
          boxKey === "courseName" ||
          boxKey === "participantName" ||
          boxKey === "certificationText"
        ) {
          return {
            ...prev,
            front: {
              ...prev.front,
              [boxKey]: { ...prev.front[boxKey], ...clamped },
            },
          };
        }
        return {
          ...prev,
          back: {
            ...prev.back,
            [boxKey]: { ...prev.back[boxKey], ...clamped },
          },
        };
      });
    },
    [],
  );

  // Atalhos de teclado de precisão (setas movem 0.1%, Shift+seta 1%, Alt+seta redimensiona)
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (
        !["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)
      ) {
        return;
      }
      const activeTag = document.activeElement?.tagName;
      if (
        activeTag === "INPUT" ||
        activeTag === "TEXTAREA" ||
        activeTag === "SELECT"
      ) {
        return;
      }

      e.preventDefault();
      const step = e.shiftKey ? 1 : 0.1;

      setLayout((prev) => {
        const currentBox =
          selectedBox === "courseName" ||
          selectedBox === "participantName" ||
          selectedBox === "certificationText"
            ? prev.front[selectedBox]
            : prev.back[selectedBox];

        const next = {
          x: currentBox.x,
          y: currentBox.y,
          width: currentBox.width,
          height: currentBox.height,
        };

        if (e.altKey) {
          if (e.key === "ArrowLeft") next.width -= step;
          if (e.key === "ArrowRight") next.width += step;
          if (e.key === "ArrowUp") next.height -= step;
          if (e.key === "ArrowDown") next.height += step;
        } else {
          if (e.key === "ArrowLeft") next.x -= step;
          if (e.key === "ArrowRight") next.x += step;
          if (e.key === "ArrowUp") next.y -= step;
          if (e.key === "ArrowDown") next.y += step;
        }

        const clamped = clampBoxCoordinates(selectedBox, next);
        if (
          selectedBox === "courseName" ||
          selectedBox === "participantName" ||
          selectedBox === "certificationText"
        ) {
          return {
            ...prev,
            front: {
              ...prev.front,
              [selectedBox]: { ...prev.front[selectedBox], ...clamped },
            },
          };
        }
        return {
          ...prev,
          back: {
            ...prev.back,
            [selectedBox]: { ...prev.back[selectedBox], ...clamped },
          },
        };
      });
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [selectedBox]);

  function handleSideSwitch(nextSide: "front" | "back") {
    setSide(nextSide);
    setSelectedBox(nextSide === "front" ? "participantName" : "syllabusTable");
  }

  async function handleImageUpload(
    targetSide: "front" | "back",
    file: File | null,
  ) {
    if (!file) return;
    setUploadingSide(targetSide);
    setError(null);
    setSuccess(null);

    try {
      const formData = new FormData();
      formData.append("side", targetSide);
      formData.append("file", file);

      const res = await fetch(`/api/admin/modules/${id}/template/upload`, {
        method: "POST",
        body: formData,
      });
      const json = (await res.json()) as {
        key?: string;
        url?: string;
        error?: string;
      };
      if (!res.ok || !json.key || !json.url) {
        setError(json.error || "Erro ao enviar imagem.");
        return;
      }

      if (targetSide === "front") {
        setFrontImageKey(json.key);
        setFrontImageUrl(`${json.url}?t=${Date.now()}`);
      } else {
        setBackImageKey(json.key);
        setBackImageUrl(`${json.url}?t=${Date.now()}`);
      }
      setSuccess(
        `Imagem da ${targetSide === "front" ? "Frente" : "Verso"} enviada com sucesso.`,
      );
    } catch {
      setError("Falha ao enviar imagem.");
    } finally {
      setUploadingSide(null);
    }
  }

  async function handleSaveLayout() {
    setSaving(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await fetch(`/api/admin/modules/${id}/template`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          frontImageKey,
          backImageKey,
          layoutConfig: layout,
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(json.error || "Erro ao salvar layout.");
        return;
      }
      setSuccess("Coordenadas e estilos salvos com sucesso.");
    } catch {
      setError("Falha de conexão ao salvar layout.");
    } finally {
      setSaving(false);
    }
  }

  async function handleTestLongestName() {
    setTestingPdf(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/modules/${id}/template/preview-pdf`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ layoutConfig: layout }),
      });
      if (!res.ok) {
        const json = (await res.json().catch(() => ({}))) as {
          error?: string;
        };
        setError(json.error || "Erro ao gerar PDF de amostra.");
        return;
      }

      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      window.open(url, "_blank", "noopener,noreferrer");
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch {
      setError("Falha ao gerar amostra de PDF.");
    } finally {
      setTestingPdf(false);
    }
  }

  function updateSyllabusTable(patch: Partial<SyllabusTableBoxConfig>) {
    setLayout((prev) => ({
      ...prev,
      back: {
        ...prev.back,
        syllabusTable: {
          ...prev.back.syllabusTable,
          ...patch,
        },
      },
    }));
  }

  const groupedSyllabus = useMemo(
    () => groupSyllabusItems(moduleData?.syllabusItems ?? []),
    [moduleData?.syllabusItems],
  );

  // Escala proporcional do preview (referência A4 landscape ~1123px)
  const scaleFactor = canvasSize.width / 1123;
  const isCompactCanvas = canvasSize.width < 460;

  const cornerHandleStyle: React.CSSProperties = {
    width: "18px",
    height: "18px",
    borderRadius: "9999px",
    backgroundColor: "#4880FF",
    border: "2px solid #ffffff",
    boxShadow: "0 1px 3px rgba(15,23,42,0.35)",
    zIndex: 30,
  };

  function nudgeSelectedBox(dx: number, dy: number) {
    const step = snapStep > 0 ? snapStep : 0.1;
    const currentBox =
      selectedBox === "courseName" ||
      selectedBox === "participantName" ||
      selectedBox === "certificationText"
        ? layout.front[selectedBox]
        : layout.back[selectedBox];

    updateBoxGeometry(selectedBox, {
      x: Number((currentBox.x + dx * step).toFixed(2)),
      y: Number((currentBox.y + dy * step).toFixed(2)),
      width: currentBox.width,
      height: currentBox.height,
    });
  }

  function renderRndBox(
    boxKey: BoxKey,
    box: { x: number; y: number; width: number; height: number },
    content: React.ReactNode,
  ) {
    const c = BOX_CONSTRAINTS[boxKey];
    const isSelected = selectedBox === boxKey;
    const pxWidth = (box.width / 100) * canvasSize.width;
    const pxHeight = (box.height / 100) * canvasSize.height;
    const pxX = (box.x / 100) * canvasSize.width;
    const pxY = (box.y / 100) * canvasSize.height;

    return (
      <Rnd
        key={boxKey}
        bounds="parent"
        size={{ width: pxWidth, height: pxHeight }}
        position={{ x: pxX, y: pxY }}
        minWidth={(c.minWidth / 100) * canvasSize.width}
        maxWidth={(c.maxWidth / 100) * canvasSize.width}
        minHeight={(c.minHeight / 100) * canvasSize.height}
        maxHeight={(c.maxHeight / 100) * canvasSize.height}
        style={{ touchAction: isSelected ? "none" : "manipulation" }}
        resizeHandleStyles={
          isSelected
            ? {
                topLeft: { ...cornerHandleStyle, left: "-9px", top: "-9px" },
                topRight: { ...cornerHandleStyle, right: "-9px", top: "-9px" },
                bottomLeft: { ...cornerHandleStyle, left: "-9px", bottom: "-9px" },
                bottomRight: { ...cornerHandleStyle, right: "-9px", bottom: "-9px" },
              }
            : undefined
        }
        onDragStart={() => setSelectedBox(boxKey)}
        onResizeStart={() => setSelectedBox(boxKey)}
        onDragStop={(_e, d) => {
          updateBoxGeometry(boxKey, {
            x: snapValue((d.x / canvasSize.width) * 100, snapStep),
            y: snapValue((d.y / canvasSize.height) * 100, snapStep),
            width: box.width,
            height: box.height,
          });
        }}
        onResizeStop={(_e, _dir, ref, _delta, pos) => {
          updateBoxGeometry(boxKey, {
            x: snapValue((pos.x / canvasSize.width) * 100, snapStep),
            y: snapValue((pos.y / canvasSize.height) * 100, snapStep),
            width: snapValue((ref.offsetWidth / canvasSize.width) * 100, snapStep),
            height: snapValue(
              (ref.offsetHeight / canvasSize.height) * 100,
              snapStep,
            ),
          });
        }}
        onClick={() => setSelectedBox(boxKey)}
        className={`group cursor-move transition-shadow ${
          isSelected
            ? "ring-2 ring-brand-500 bg-brand-500/10"
            : "ring-1 ring-dashed ring-slate-500/70 hover:ring-brand-400"
        }`}
      >
        <div className="relative w-full h-full overflow-hidden flex items-center px-1.5">
          <span
            className={`absolute top-0 left-0 font-semibold leading-none rounded-br z-20 ${
              isCompactCanvas ? "px-1 py-0.5 text-[8px]" : "px-1.5 py-0.5 text-[10px]"
            } ${
              isSelected
                ? "bg-brand-600 text-white"
                : "bg-slate-800/80 text-white"
            }`}
          >
            {c.label}
          </span>
          {content}
        </div>
      </Rnd>
    );
  }

  if (loading || !moduleData) {
    return (
      <Card className="p-8 text-sm text-slate-600">
        Carregando editor visual...
      </Card>
    );
  }

  const activeBoxConfig =
    selectedBox === "courseName" ||
    selectedBox === "participantName" ||
    selectedBox === "certificationText"
      ? layout.front[selectedBox]
      : layout.back[selectedBox];

  const tbl = layout.back.syllabusTable;
  const colNameWidth = Number(
    (100 - tbl.colTypeWidth - tbl.colHoursWidth).toFixed(1),
  );

  return (
    <div className="space-y-5">
      <CertificateFontsLoader families={usedFontFamilies} />

      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="min-w-0">
          <Link
            href={`/admin/modulos/${id}`}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-brand-700"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Voltar ao Módulo {moduleData.code}
          </Link>
          <h1 className="text-[24px] sm:text-[30px] font-bold tracking-tight text-[#202224] mt-1">
            Editor Visual Frente e Verso
          </h1>
          <p className="text-sm text-[#606060] break-words">{moduleData.name}</p>
        </div>

        <div className="grid grid-cols-1 sm:flex sm:flex-wrap items-center gap-2 w-full lg:w-auto shrink-0">
          <Button
            variant="outline"
            onClick={handleTestLongestName}
            disabled={testingPdf}
            className="w-full sm:w-auto"
          >
            <FileDown className="h-4 w-4 shrink-0" />
            {testingPdf
              ? "Gerando amostra..."
              : "Testar com Maior Nome do Módulo"}
          </Button>
          <Button onClick={handleSaveLayout} disabled={saving} className="w-full sm:w-auto">
            <Save className="h-4 w-4 shrink-0" />
            {saving ? "Salvando..." : "Salvar Layout"}
          </Button>
        </div>
      </div>

      {error && <Alert variant="danger">{error}</Alert>}
      {success && <Alert variant="success">{success}</Alert>}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Canvas A4 Paisagem */}
        <div className="xl:col-span-8 space-y-3 min-w-0">
          <Card className="p-3 sm:p-3.5 flex flex-wrap items-center justify-between gap-2.5 sm:gap-3">
            <div className="inline-flex rounded-lg bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => handleSideSwitch("front")}
                className={`rounded-md px-3.5 py-2 sm:py-1.5 text-xs sm:text-sm font-medium transition-colors ${
                  side === "front"
                    ? "bg-white text-brand-700 shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Frente
              </button>
              <button
                type="button"
                onClick={() => handleSideSwitch("back")}
                className={`rounded-md px-3.5 py-2 sm:py-1.5 text-xs sm:text-sm font-medium transition-colors ${
                  side === "back"
                    ? "bg-white text-brand-700 shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Verso
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 min-h-[38px] sm:min-h-[32px] text-xs">
                <button
                  type="button"
                  onClick={() => {
                    const idx = ZOOM_LEVELS.indexOf(
                      zoom as (typeof ZOOM_LEVELS)[number],
                    );
                    if (idx > 0) setZoom(ZOOM_LEVELS[idx - 1]);
                  }}
                  disabled={zoom <= ZOOM_LEVELS[0]}
                  className="p-1.5 sm:p-0.5 text-slate-600 hover:text-slate-900 disabled:opacity-30"
                  title="Diminuir zoom"
                  aria-label="Diminuir zoom"
                >
                  <ZoomOut className="h-3.5 w-3.5" />
                </button>
                <span className="font-mono w-10 text-center tabular-nums">
                  {zoom}%
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const idx = ZOOM_LEVELS.indexOf(
                      zoom as (typeof ZOOM_LEVELS)[number],
                    );
                    if (idx < ZOOM_LEVELS.length - 1)
                      setZoom(ZOOM_LEVELS[idx + 1]);
                  }}
                  disabled={zoom >= ZOOM_LEVELS[ZOOM_LEVELS.length - 1]}
                  className="p-1.5 sm:p-0.5 text-slate-600 hover:text-slate-900 disabled:opacity-30"
                  title="Aumentar zoom"
                  aria-label="Aumentar zoom"
                >
                  <ZoomIn className="h-3.5 w-3.5" />
                </button>
              </div>

              <button
                type="button"
                onClick={() => setShowGuides((v) => !v)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 min-h-[38px] sm:min-h-[32px] text-xs font-medium transition-colors ${
                  showGuides
                    ? "border-brand-300 bg-brand-50 text-brand-700"
                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                }`}
                title="Exibir grade e linhas centrais"
              >
                <Grid className="h-3.5 w-3.5" />
                Guias
              </button>

              <select
                aria-label="Precisão de encaixe"
                value={String(snapStep)}
                onChange={(e) => setSnapStep(Number.parseFloat(e.target.value))}
                className="min-h-[38px] sm:min-h-[32px] sm:h-8 rounded-lg border border-slate-200 bg-white px-2 text-xs text-slate-700"
              >
                <option value="0.1">Snap 0.1%</option>
                <option value="0.5">Snap 0.5%</option>
                <option value="1">Snap 1%</option>
              </select>

              <label className="inline-flex items-center gap-1.5 cursor-pointer rounded-lg border border-slate-300 bg-white px-2.5 min-h-[38px] sm:min-h-[32px] text-xs font-medium text-slate-700 hover:bg-slate-50">
                <Upload className="h-3.5 w-3.5" />
                {uploadingSide === side
                  ? "Enviando..."
                  : `Imagem (${side === "front" ? "Frente" : "Verso"})`}
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="sr-only"
                  onChange={(e) =>
                    handleImageUpload(side, e.target.files?.[0] ?? null)
                  }
                />
              </label>
            </div>
          </Card>

          {/* Seletor rápido de caixas para toque e precisão */}
          <div className="flex flex-wrap items-center gap-1.5 px-1">
            <span className="text-[11px] font-medium text-slate-500 mr-1">
              Caixa ativa:
            </span>
            {(side === "front"
              ? (["courseName", "participantName", "certificationText"] as BoxKey[])
              : (["syllabusTable", "validationCode"] as BoxKey[])
            ).map((key) => {
              const active = selectedBox === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setSelectedBox(key)}
                  className={`rounded-full px-3 py-1.5 sm:py-1 text-xs font-bold border transition-colors ${
                    active
                      ? "border-[#4880FF] bg-[#4880FF] text-white shadow-sm"
                      : "border-[#D5D5D5] bg-white text-[#202224] hover:bg-[#F5F6FA]"
                  }`}
                >
                  {BOX_CONSTRAINTS[key].label}
                </button>
              );
            })}
          </div>

          {side === "front" && (
            <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-2 text-xs text-slate-600 px-1">
              <span className="shrink-0 font-medium">Nome no preview:</span>
              <Input
                value={previewName}
                onChange={(e) => setPreviewName(e.target.value)}
                placeholder="Digite um nome para testar tamanho no canvas"
                className="h-9 sm:h-8 text-sm sm:text-xs max-w-full sm:max-w-sm"
              />
              <span className="hidden md:inline text-[11px] text-slate-500">
                Dica: use as setas do teclado para mover 0.1% (Shift = 1%, Alt +
                setas = redimensionar).
              </span>
            </div>
          )}

          <Card className="p-2 sm:p-3 bg-slate-200/70 overflow-auto max-h-[76vh]">
            <div
              style={{ width: `${zoom}%` }}
              className="mx-auto transition-[width] duration-150"
            >
              <div
                ref={canvasRef}
                className="relative w-full aspect-[297/210] bg-white shadow-md overflow-hidden select-none rounded border border-slate-300"
              >
                {(side === "front" ? frontImageUrl : backImageUrl) ? (
                  <img
                    src={side === "front" ? frontImageUrl : backImageUrl}
                    alt={`Imagem base ${side}`}
                    className="absolute inset-0 w-full h-full object-fill pointer-events-none"
                  />
                ) : (
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-slate-400 text-sm gap-2 pointer-events-none">
                    <ImageIcon className="h-10 w-10" />
                    <span>
                      Envie a imagem base da{" "}
                      {side === "front" ? "Frente" : "Verso"} (PNG/JPG A4
                      paisagem)
                    </span>
                  </div>
                )}

                {showGuides && (
                  <div
                    className="absolute inset-0 pointer-events-none z-10"
                    style={{
                      backgroundImage:
                        "linear-gradient(to right, rgba(27,79,156,0.08) 1px, transparent 1px), linear-gradient(to bottom, rgba(27,79,156,0.08) 1px, transparent 1px)",
                      backgroundSize: "5% 5%",
                    }}
                  >
                    <div className="absolute inset-y-0 left-1/2 border-l border-dashed border-brand-500/45" />
                    <div className="absolute inset-x-0 top-1/2 border-t border-dashed border-brand-500/45" />
                  </div>
                )}

                {side === "front" ? (
                  <>
                    {renderRndBox(
                      "courseName",
                      layout.front.courseName,
                      <div
                        className="w-full leading-tight"
                        style={{
                          fontFamily: getFontCssFamily(
                            layout.front.courseName.fontFamily,
                          ),
                          fontSize: `${layout.front.courseName.fontSizeMax * scaleFactor * 1.25}px`,
                          color: layout.front.courseName.color,
                          textAlign: layout.front.courseName.align,
                          fontWeight: layout.front.courseName.bold ? 700 : 400,
                          textTransform: layout.front.courseName.uppercase
                            ? "uppercase"
                            : "none",
                        }}
                      >
                        {moduleData.name}
                      </div>,
                    )}

                    {renderRndBox(
                      "participantName",
                      layout.front.participantName,
                      <div
                        className="w-full leading-tight"
                        style={{
                          fontFamily: getFontCssFamily(
                            layout.front.participantName.fontFamily,
                          ),
                          fontSize: `${layout.front.participantName.fontSizeMax * scaleFactor * 1.15}px`,
                          color: layout.front.participantName.color,
                          textAlign: layout.front.participantName.align,
                          fontWeight: layout.front.participantName.bold
                            ? 700
                            : 400,
                          textTransform: layout.front.participantName.uppercase
                            ? "uppercase"
                            : "none",
                        }}
                      >
                        {previewName || "Maria Clara Oliveira"}
                      </div>,
                    )}

                    {renderRndBox(
                      "certificationText",
                      layout.front.certificationText,
                      <div
                        className="w-full leading-snug"
                        style={{
                          fontFamily: getFontCssFamily(
                            layout.front.certificationText.fontFamily,
                          ),
                          fontSize: `${layout.front.certificationText.fontSizeMax * scaleFactor * 1.2}px`,
                          color: layout.front.certificationText.color,
                          textAlign: layout.front.certificationText.align,
                          fontWeight: layout.front.certificationText.bold
                            ? 700
                            : 400,
                          textTransform: layout.front.certificationText
                            .uppercase
                            ? "uppercase"
                            : "none",
                        }}
                      >
                        {interpolateCertificationText(
                          layout.front.certificationText.templateText,
                          {
                            nome: previewName || "Maria Clara Oliveira",
                            cpf: "000.123.456-00",
                            curso: moduleData.name,
                            periodo: moduleData.periodLabel,
                            carga_horaria: moduleData.workloadHours,
                          },
                        )}
                      </div>,
                    )}
                  </>
                ) : (
                  <>
                    {renderRndBox(
                      "syllabusTable",
                      layout.back.syllabusTable,
                      <div className="w-full h-full overflow-hidden flex flex-col justify-start pt-3">
                        <table
                          className="w-full border-collapse table-fixed"
                          style={{
                            backgroundColor: tbl.bodyBgColor,
                          }}
                        >
                          <thead>
                            <tr
                              style={{
                                backgroundColor: tbl.headerBgColor,
                                color: tbl.headerTextColor,
                                fontFamily: getFontCssFamily(
                                  tbl.headerFontFamily,
                                ),
                                fontSize: `${tbl.headerFontSize * scaleFactor * 1.2}px`,
                                fontWeight: tbl.headerBold ? 700 : 400,
                                textTransform: tbl.headerUppercase
                                  ? "uppercase"
                                  : "none",
                                height:
                                  tbl.headerRowHeight > 0
                                    ? `${tbl.headerRowHeight * scaleFactor}px`
                                    : undefined,
                              }}
                            >
                              <th
                                className="border text-center"
                                style={{
                                  width: `${tbl.colTypeWidth}%`,
                                  borderColor: tbl.borderColor,
                                  borderWidth: `${tbl.borderWidth}px`,
                                  padding: `${tbl.cellPaddingY * scaleFactor}px ${tbl.cellPaddingX * scaleFactor}px`,
                                }}
                              >
                                MÓDULOS
                              </th>
                              <th
                                className="border text-left"
                                style={{
                                  width: `${colNameWidth}%`,
                                  borderColor: tbl.borderColor,
                                  borderWidth: `${tbl.borderWidth}px`,
                                  padding: `${tbl.cellPaddingY * scaleFactor}px ${tbl.cellPaddingX * scaleFactor}px`,
                                }}
                              >
                                TEMÁTICA
                              </th>
                              <th
                                className="border text-center"
                                style={{
                                  width: `${tbl.colHoursWidth}%`,
                                  borderColor: tbl.borderColor,
                                  borderWidth: `${tbl.borderWidth}px`,
                                  padding: `${tbl.cellPaddingY * scaleFactor}px ${tbl.cellPaddingX * scaleFactor}px`,
                                }}
                              >
                                CARGA HORÁRIA
                              </th>
                            </tr>
                          </thead>
                          <tbody
                            style={{
                              fontFamily: getFontCssFamily(tbl.bodyFontFamily),
                              fontSize: `${tbl.fontSizeMax * scaleFactor * 1.15}px`,
                              color: tbl.textColor,
                            }}
                          >
                            {(groupedSyllabus.rows.length > 0
                              ? groupedSyllabus.rows
                              : [
                                  {
                                    order: 1,
                                    contentType: "MÓDULO I",
                                    contentName:
                                      "Exemplo de conteúdo programático",
                                    hours: 20,
                                    isFirstInGroup: true,
                                    rowSpan: 1,
                                  },
                                  {
                                    order: 2,
                                    contentType: "SEMINÁRIO",
                                    contentName: "Palestra 1",
                                    hours: 4,
                                    isFirstInGroup: true,
                                    rowSpan: 2,
                                  },
                                  {
                                    order: 3,
                                    contentType: "SEMINÁRIO",
                                    contentName: "Palestra 2",
                                    hours: 4,
                                    isFirstInGroup: false,
                                    rowSpan: 0,
                                  },
                                ]
                            ).map((r, i) => (
                              <tr
                                key={i}
                                style={{
                                  height:
                                    tbl.bodyRowHeight > 0
                                      ? `${tbl.bodyRowHeight * scaleFactor}px`
                                      : undefined,
                                }}
                              >
                                {r.isFirstInGroup && (
                                  <td
                                    rowSpan={r.rowSpan}
                                    className="border text-center align-middle"
                                    style={{
                                      borderColor: tbl.borderColor,
                                      borderWidth: `${tbl.borderWidth}px`,
                                      padding: `${tbl.cellPaddingY * scaleFactor}px ${tbl.cellPaddingX * scaleFactor}px`,
                                      fontWeight: tbl.typeColumnBold
                                        ? 700
                                        : 400,
                                      textTransform: tbl.typeColumnUppercase
                                        ? "uppercase"
                                        : "none",
                                    }}
                                  >
                                    {r.contentType}
                                  </td>
                                )}
                                <td
                                  className="border align-middle"
                                  style={{
                                    borderColor: tbl.borderColor,
                                    borderWidth: `${tbl.borderWidth}px`,
                                    padding: `${tbl.cellPaddingY * scaleFactor}px ${tbl.cellPaddingX * scaleFactor}px`,
                                  }}
                                >
                                  {r.contentName}
                                </td>
                                <td
                                  className="border text-center align-middle"
                                  style={{
                                    borderColor: tbl.borderColor,
                                    borderWidth: `${tbl.borderWidth}px`,
                                    padding: `${tbl.cellPaddingY * scaleFactor}px ${tbl.cellPaddingX * scaleFactor}px`,
                                  }}
                                >
                                  {r.hours} h
                                </td>
                              </tr>
                            ))}
                          </tbody>
                          <tfoot>
                            <tr
                              style={{
                                backgroundColor: tbl.footerBgColor,
                                color: tbl.footerTextColor,
                                fontFamily: getFontCssFamily(
                                  tbl.footerFontFamily,
                                ),
                                fontSize: `${tbl.footerFontSize * scaleFactor * 1.2}px`,
                                fontWeight: tbl.footerBold ? 700 : 400,
                                textTransform: tbl.footerUppercase
                                  ? "uppercase"
                                  : "none",
                                height:
                                  tbl.footerRowHeight > 0
                                    ? `${tbl.footerRowHeight * scaleFactor}px`
                                    : undefined,
                              }}
                            >
                              <td
                                colSpan={2}
                                className="border text-right"
                                style={{
                                  borderColor: tbl.borderColor,
                                  borderWidth: `${tbl.borderWidth}px`,
                                  padding: `${tbl.cellPaddingY * scaleFactor}px ${tbl.cellPaddingX * scaleFactor}px`,
                                }}
                              >
                                TOTAL
                              </td>
                              <td
                                className="border text-center"
                                style={{
                                  borderColor: tbl.borderColor,
                                  borderWidth: `${tbl.borderWidth}px`,
                                  padding: `${tbl.cellPaddingY * scaleFactor}px ${tbl.cellPaddingX * scaleFactor}px`,
                                }}
                              >
                                {groupedSyllabus.totalHours ||
                                  moduleData.workloadHours}{" "}
                                h
                              </td>
                            </tr>
                          </tfoot>
                        </table>
                      </div>,
                    )}

                    {renderRndBox(
                      "validationCode",
                      layout.back.validationCode,
                      <div
                        className="w-full flex items-center justify-center gap-2"
                        style={{
                          fontFamily: getFontCssFamily(
                            layout.back.validationCode.fontFamily,
                          ),
                          fontSize: `${layout.back.validationCode.fontSizeMax * scaleFactor * 1.25}px`,
                          color: layout.back.validationCode.color,
                          textAlign: layout.back.validationCode.align,
                          fontWeight: layout.back.validationCode.bold
                            ? 700
                            : 400,
                        }}
                      >
                        {layout.back.validationCode.showQrCode && (
                          <span className="inline-flex h-7 w-7 bg-white border border-slate-400 rounded-sm text-[7px] text-slate-800 items-center justify-center shrink-0">
                            QR
                          </span>
                        )}
                        <span>
                          {moduleData.validationPrefix}
                          {moduleData.validationYear}/123456
                        </span>
                      </div>,
                    )}
                  </>
                )}
              </div>
            </div>
          </Card>
        </div>

        {/* Inspector de Propriedades */}
        <Card className="xl:col-span-4 p-4 sm:p-5 space-y-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-slate-900">
              {BOX_CONSTRAINTS[selectedBox].label}
            </h2>
            <Badge variant="brand">
              L {BOX_CONSTRAINTS[selectedBox].minWidth}–
              {BOX_CONSTRAINTS[selectedBox].maxWidth}%
            </Badge>
          </div>

          {/* Coordenadas de Alta Precisão (%) */}
          <div className="space-y-2.5">
            <div className="grid grid-cols-2 gap-2.5">
              {(
                [
                  { key: "x", label: "Posição X (%)" },
                  { key: "y", label: "Posição Y (%)" },
                  { key: "width", label: "Largura (%)" },
                  { key: "height", label: "Altura (%)" },
                ] as const
              ).map(({ key, label }) => (
                <div key={key}>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    {label}
                  </label>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        updateBoxGeometry(selectedBox, {
                          x: activeBoxConfig.x,
                          y: activeBoxConfig.y,
                          width: activeBoxConfig.width,
                          height: activeBoxConfig.height,
                          [key]: Number((activeBoxConfig[key] - 0.1).toFixed(2)),
                        })
                      }
                      className="h-10 w-9 sm:h-8 sm:w-7 shrink-0 rounded border border-slate-300 bg-slate-50 flex items-center justify-center text-slate-700 hover:bg-slate-100"
                      title="Diminuir 0.1%"
                      aria-label={`Diminuir ${label}`}
                    >
                      <Minus className="h-3.5 w-3.5 sm:h-3 sm:w-3" />
                    </button>
                    <Input
                      type="number"
                      step="0.1"
                      value={activeBoxConfig[key]}
                      onChange={(e) =>
                        updateBoxGeometry(selectedBox, {
                          x: activeBoxConfig.x,
                          y: activeBoxConfig.y,
                          width: activeBoxConfig.width,
                          height: activeBoxConfig.height,
                          [key]: Number.parseFloat(e.target.value) || 0,
                        })
                      }
                      className="h-10 sm:h-8 px-1.5 text-center text-sm sm:text-xs font-mono"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        updateBoxGeometry(selectedBox, {
                          x: activeBoxConfig.x,
                          y: activeBoxConfig.y,
                          width: activeBoxConfig.width,
                          height: activeBoxConfig.height,
                          [key]: Number((activeBoxConfig[key] + 0.1).toFixed(2)),
                        })
                      }
                      className="h-10 w-9 sm:h-8 sm:w-7 shrink-0 rounded border border-slate-300 bg-slate-50 flex items-center justify-center text-slate-700 hover:bg-slate-100"
                      title="Aumentar 0.1%"
                      aria-label={`Aumentar ${label}`}
                    >
                      <Plus className="h-3.5 w-3.5 sm:h-3 sm:w-3" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Ajuste direcional touch (D-Pad) */}
            <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2">
              <span className="text-[11px] font-medium text-slate-600">
                Mover ({snapStep}%)
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => nudgeSelectedBox(-1, 0)}
                  className="h-9 w-9 sm:h-8 sm:w-8 rounded border border-slate-300 bg-white flex items-center justify-center text-slate-700 hover:bg-slate-100"
                  aria-label="Mover caixa para esquerda"
                >
                  <ArrowLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => nudgeSelectedBox(0, -1)}
                  className="h-9 w-9 sm:h-8 sm:w-8 rounded border border-slate-300 bg-white flex items-center justify-center text-slate-700 hover:bg-slate-100"
                  aria-label="Mover caixa para cima"
                >
                  <ArrowUp className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => nudgeSelectedBox(0, 1)}
                  className="h-9 w-9 sm:h-8 sm:w-8 rounded border border-slate-300 bg-white flex items-center justify-center text-slate-700 hover:bg-slate-100"
                  aria-label="Mover caixa para baixo"
                >
                  <ArrowDown className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => nudgeSelectedBox(1, 0)}
                  className="h-9 w-9 sm:h-8 sm:w-8 rounded border border-slate-300 bg-white flex items-center justify-center text-slate-700 hover:bg-slate-100"
                  aria-label="Mover caixa para direita"
                >
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  updateBoxGeometry(selectedBox, {
                    x: Number(((100 - activeBoxConfig.width) / 2).toFixed(2)),
                    y: activeBoxConfig.y,
                    width: activeBoxConfig.width,
                    height: activeBoxConfig.height,
                  })
                }
              >
                <AlignHorizontalJustifyCenter className="h-3.5 w-3.5" />
                Centralizar H
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  updateBoxGeometry(selectedBox, {
                    x: activeBoxConfig.x,
                    y: Number(((100 - activeBoxConfig.height) / 2).toFixed(2)),
                    width: activeBoxConfig.width,
                    height: activeBoxConfig.height,
                  })
                }
              >
                <AlignVerticalJustifyCenter className="h-3.5 w-3.5" />
                Centralizar V
              </Button>
            </div>
          </div>

          {selectedBox !== "syllabusTable" ? (
            <>
              <div className="grid grid-cols-2 gap-3 border-t border-slate-200 pt-4">
                <div className="col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Fonte (23 opções disponíveis)
                  </label>
                  <FontSelect
                    value={
                      (
                        activeBoxConfig as LayoutConfig["front"]["participantName"]
                      ).fontFamily
                    }
                    onChange={(val: FontFamilyOption) => {
                      setLayout((prev) => {
                        if (selectedBox === "validationCode") {
                          return {
                            ...prev,
                            back: {
                              ...prev.back,
                              validationCode: {
                                ...prev.back.validationCode,
                                fontFamily: val,
                              },
                            },
                          };
                        }
                        return {
                          ...prev,
                          front: {
                            ...prev.front,
                            [selectedBox]: {
                              ...prev.front[
                                selectedBox as
                                  | "courseName"
                                  | "participantName"
                                  | "certificationText"
                              ],
                              fontFamily: val,
                            },
                          },
                        };
                      });
                    }}
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Fonte Mín (pt)
                  </label>
                  <Input
                    type="number"
                    min={6}
                    max={100}
                    value={activeBoxConfig.fontSizeMin}
                    onChange={(e) => {
                      const val = Number.parseFloat(e.target.value) || 8;
                      setLayout((prev) => {
                        if (selectedBox === "validationCode") {
                          return {
                            ...prev,
                            back: {
                              ...prev.back,
                              validationCode: {
                                ...prev.back.validationCode,
                                fontSizeMin: val,
                              },
                            },
                          };
                        }
                        return {
                          ...prev,
                          front: {
                            ...prev.front,
                            [selectedBox]: {
                              ...prev.front[
                                selectedBox as
                                  | "courseName"
                                  | "participantName"
                                  | "certificationText"
                              ],
                              fontSizeMin: val,
                            },
                          },
                        };
                      });
                    }}
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Fonte Máx (pt)
                  </label>
                  <Input
                    type="number"
                    min={6}
                    max={120}
                    value={activeBoxConfig.fontSizeMax}
                    onChange={(e) => {
                      const val = Number.parseFloat(e.target.value) || 14;
                      setLayout((prev) => {
                        if (selectedBox === "validationCode") {
                          return {
                            ...prev,
                            back: {
                              ...prev.back,
                              validationCode: {
                                ...prev.back.validationCode,
                                fontSizeMax: val,
                              },
                            },
                          };
                        }
                        return {
                          ...prev,
                          front: {
                            ...prev.front,
                            [selectedBox]: {
                              ...prev.front[
                                selectedBox as
                                  | "courseName"
                                  | "participantName"
                                  | "certificationText"
                              ],
                              fontSizeMax: val,
                            },
                          },
                        };
                      });
                    }}
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Alinhamento
                  </label>
                  <Select
                    value={
                      (
                        activeBoxConfig as LayoutConfig["front"]["participantName"]
                      ).align
                    }
                    onChange={(e) => {
                      const val = e.target.value as TextAlignOption;
                      setLayout((prev) => {
                        if (selectedBox === "validationCode") {
                          return {
                            ...prev,
                            back: {
                              ...prev.back,
                              validationCode: {
                                ...prev.back.validationCode,
                                align: val,
                              },
                            },
                          };
                        }
                        return {
                          ...prev,
                          front: {
                            ...prev.front,
                            [selectedBox]: {
                              ...prev.front[
                                selectedBox as
                                  | "courseName"
                                  | "participantName"
                                  | "certificationText"
                              ],
                              align: val,
                            },
                          },
                        };
                      });
                    }}
                  >
                    <option value="left">Esquerda</option>
                    <option value="center">Centralizado</option>
                    <option value="right">Direita</option>
                    <option value="justify">Justificado</option>
                  </Select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Cor do Texto
                  </label>
                  <input
                    type="color"
                    value={
                      (
                        activeBoxConfig as LayoutConfig["front"]["participantName"]
                      ).color
                    }
                    onChange={(e) => {
                      const val = e.target.value;
                      setLayout((prev) => {
                        if (selectedBox === "validationCode") {
                          return {
                            ...prev,
                            back: {
                              ...prev.back,
                              validationCode: {
                                ...prev.back.validationCode,
                                color: val,
                              },
                            },
                          };
                        }
                        return {
                          ...prev,
                          front: {
                            ...prev.front,
                            [selectedBox]: {
                              ...prev.front[
                                selectedBox as
                                  | "courseName"
                                  | "participantName"
                                  | "certificationText"
                              ],
                              color: val,
                            },
                          },
                        };
                      });
                    }}
                    className="h-10 w-full rounded-lg border border-slate-300 bg-white p-1 cursor-pointer"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-4 text-xs">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={
                      (
                        activeBoxConfig as LayoutConfig["front"]["participantName"]
                      ).bold
                    }
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setLayout((prev) => {
                        if (selectedBox === "validationCode") {
                          return {
                            ...prev,
                            back: {
                              ...prev.back,
                              validationCode: {
                                ...prev.back.validationCode,
                                bold: checked,
                              },
                            },
                          };
                        }
                        return {
                          ...prev,
                          front: {
                            ...prev.front,
                            [selectedBox]: {
                              ...prev.front[
                                selectedBox as
                                  | "courseName"
                                  | "participantName"
                                  | "certificationText"
                              ],
                              bold: checked,
                            },
                          },
                        };
                      });
                    }}
                  />
                  Negrito
                </label>

                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={
                      (
                        activeBoxConfig as LayoutConfig["front"]["participantName"]
                      ).uppercase
                    }
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setLayout((prev) => {
                        if (selectedBox === "validationCode") {
                          return {
                            ...prev,
                            back: {
                              ...prev.back,
                              validationCode: {
                                ...prev.back.validationCode,
                                uppercase: checked,
                              },
                            },
                          };
                        }
                        return {
                          ...prev,
                          front: {
                            ...prev.front,
                            [selectedBox]: {
                              ...prev.front[
                                selectedBox as
                                  | "courseName"
                                  | "participantName"
                                  | "certificationText"
                              ],
                              uppercase: checked,
                            },
                          },
                        };
                      });
                    }}
                  />
                  Caixa Alta
                </label>

                {selectedBox === "validationCode" && (
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={layout.back.validationCode.showQrCode}
                      onChange={(e) =>
                        setLayout((prev) => ({
                          ...prev,
                          back: {
                            ...prev.back,
                            validationCode: {
                              ...prev.back.validationCode,
                              showQrCode: e.target.checked,
                            },
                          },
                        }))
                      }
                    />
                    Incluir QR Code
                  </label>
                )}
              </div>

              {selectedBox === "certificationText" && (
                <div className="space-y-2 border-t border-slate-200 pt-4">
                  <label className="block text-xs font-medium text-slate-700">
                    Texto de Certificação
                  </label>
                  <textarea
                    rows={4}
                    value={layout.front.certificationText.templateText}
                    onChange={(e) =>
                      setLayout((prev) => ({
                        ...prev,
                        front: {
                          ...prev.front,
                          certificationText: {
                            ...prev.front.certificationText,
                            templateText: e.target.value,
                          },
                        },
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 p-2.5 text-xs focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
                  />
                  <div className="flex flex-wrap gap-1.5">
                    {VARIABLES.map((v) => (
                      <button
                        key={v}
                        type="button"
                        onClick={() =>
                          setLayout((prev) => ({
                            ...prev,
                            front: {
                              ...prev.front,
                              certificationText: {
                                ...prev.front.certificationText,
                                templateText: `${prev.front.certificationText.templateText} ${v}`,
                              },
                            },
                          }))
                        }
                        className="rounded border border-slate-300 bg-slate-100 px-2 py-0.5 font-mono text-[11px] text-slate-700 hover:bg-slate-200"
                      >
                        + {v}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="space-y-4 border-t border-slate-200 pt-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1 rounded-lg bg-slate-100 p-1 text-xs font-medium">
                {(
                  [
                    { key: "cells", label: "Células" },
                    { key: "header", label: "Cabeçalho" },
                    { key: "body", label: "Corpo" },
                    { key: "footer", label: "Rodapé" },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setSyllabusTab(tab.key)}
                    className={`rounded-md py-2 sm:py-1.5 transition-colors ${
                      syllabusTab === tab.key
                        ? "bg-white text-brand-700 shadow-sm"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {syllabusTab === "cells" && (
                <div className="space-y-3">
                  <div>
                    <div className="flex justify-between text-xs font-medium text-slate-700 mb-1">
                      <span>Coluna Módulos</span>
                      <span className="font-mono">{tbl.colTypeWidth}%</span>
                    </div>
                    <input
                      type="range"
                      min={10}
                      max={50}
                      step={1}
                      value={tbl.colTypeWidth}
                      onChange={(e) => {
                        const nextType = Number.parseFloat(e.target.value);
                        const maxAllowed = 80 - tbl.colHoursWidth;
                        updateSyllabusTable({
                          colTypeWidth: Math.min(nextType, maxAllowed),
                        });
                      }}
                      className="w-full accent-brand-600"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between text-xs font-medium text-slate-700 mb-1">
                      <span>Coluna Carga Horária</span>
                      <span className="font-mono">{tbl.colHoursWidth}%</span>
                    </div>
                    <input
                      type="range"
                      min={8}
                      max={40}
                      step={1}
                      value={tbl.colHoursWidth}
                      onChange={(e) => {
                        const nextHours = Number.parseFloat(e.target.value);
                        const maxAllowed = 80 - tbl.colTypeWidth;
                        updateSyllabusTable({
                          colHoursWidth: Math.min(nextHours, maxAllowed),
                        });
                      }}
                      className="w-full accent-brand-600"
                    />
                  </div>

                  <div className="rounded border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs flex justify-between">
                    <span className="text-slate-600">
                      Coluna Temática (auto):
                    </span>
                    <span className="font-mono font-semibold text-slate-900">
                      {colNameWidth}%
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">
                        Alt. Cabeç. (px)
                      </label>
                      <Input
                        type="number"
                        min={0}
                        max={80}
                        value={tbl.headerRowHeight}
                        onChange={(e) =>
                          updateSyllabusTable({
                            headerRowHeight: Math.max(
                              0,
                              Math.min(80, Number.parseInt(e.target.value, 10) || 0),
                            ),
                          })
                        }
                        className="h-8 px-2 text-xs font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">
                        Alt. Corpo (px)
                      </label>
                      <Input
                        type="number"
                        min={0}
                        max={80}
                        value={tbl.bodyRowHeight}
                        onChange={(e) =>
                          updateSyllabusTable({
                            bodyRowHeight: Math.max(
                              0,
                              Math.min(80, Number.parseInt(e.target.value, 10) || 0),
                            ),
                          })
                        }
                        className="h-8 px-2 text-xs font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">
                        Alt. Rodapé (px)
                      </label>
                      <Input
                        type="number"
                        min={0}
                        max={80}
                        value={tbl.footerRowHeight}
                        onChange={(e) =>
                          updateSyllabusTable({
                            footerRowHeight: Math.max(
                              0,
                              Math.min(80, Number.parseInt(e.target.value, 10) || 0),
                            ),
                          })
                        }
                        className="h-8 px-2 text-xs font-mono"
                      />
                    </div>
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Altura 0 = ajuste automático pelo conteúdo da célula.
                  </p>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">
                        Padding Vertical (px)
                      </label>
                      <Input
                        type="number"
                        min={0}
                        max={24}
                        value={tbl.cellPaddingY}
                        onChange={(e) =>
                          updateSyllabusTable({
                            cellPaddingY: Math.max(
                              0,
                              Math.min(24, Number.parseInt(e.target.value, 10) || 0),
                            ),
                          })
                        }
                        className="h-8 text-xs font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">
                        Padding Horizontal (px)
                      </label>
                      <Input
                        type="number"
                        min={0}
                        max={24}
                        value={tbl.cellPaddingX}
                        onChange={(e) =>
                          updateSyllabusTable({
                            cellPaddingX: Math.max(
                              0,
                              Math.min(24, Number.parseInt(e.target.value, 10) || 0),
                            ),
                          })
                        }
                        className="h-8 text-xs font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">
                        Espessura Borda (px)
                      </label>
                      <Input
                        type="number"
                        min={0.5}
                        max={3}
                        step={0.1}
                        value={tbl.borderWidth}
                        onChange={(e) =>
                          updateSyllabusTable({
                            borderWidth: Math.max(
                              0.5,
                              Math.min(
                                3,
                                Number.parseFloat(e.target.value) || 1.2,
                              ),
                            ),
                          })
                        }
                        className="h-8 text-xs font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">
                        Cor da Borda
                      </label>
                      <input
                        type="color"
                        value={tbl.borderColor}
                        onChange={(e) =>
                          updateSyllabusTable({ borderColor: e.target.value })
                        }
                        className="h-8 w-full rounded border border-slate-300 p-0.5 cursor-pointer"
                      />
                    </div>
                  </div>
                </div>
              )}

              {syllabusTab === "header" && (
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Fonte do Cabeçalho
                    </label>
                    <FontSelect
                      value={tbl.headerFontFamily}
                      onChange={(val) =>
                        updateSyllabusTable({ headerFontFamily: val })
                      }
                    />
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">
                        Tamanho (pt)
                      </label>
                      <Input
                        type="number"
                        min={6}
                        max={28}
                        value={tbl.headerFontSize}
                        onChange={(e) =>
                          updateSyllabusTable({
                            headerFontSize: Math.max(
                              6,
                              Math.min(
                                28,
                                Number.parseFloat(e.target.value) || 10,
                              ),
                            ),
                          })
                        }
                        className="h-9 text-xs font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">
                        Fundo
                      </label>
                      <input
                        type="color"
                        value={tbl.headerBgColor}
                        onChange={(e) =>
                          updateSyllabusTable({ headerBgColor: e.target.value })
                        }
                        className="h-9 w-full rounded border border-slate-300 p-0.5 cursor-pointer"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">
                        Texto
                      </label>
                      <input
                        type="color"
                        value={tbl.headerTextColor}
                        onChange={(e) =>
                          updateSyllabusTable({ headerTextColor: e.target.value })
                        }
                        className="h-9 w-full rounded border border-slate-300 p-0.5 cursor-pointer"
                      />
                    </div>
                  </div>
                  <div className="flex items-center gap-4 text-xs">
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={tbl.headerBold}
                        onChange={(e) =>
                          updateSyllabusTable({ headerBold: e.target.checked })
                        }
                      />
                      Negrito
                    </label>
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={tbl.headerUppercase}
                        onChange={(e) =>
                          updateSyllabusTable({
                            headerUppercase: e.target.checked,
                          })
                        }
                      />
                      Caixa Alta
                    </label>
                  </div>
                </div>
              )}

              {syllabusTab === "body" && (
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Fonte das Células do Corpo
                    </label>
                    <FontSelect
                      value={tbl.bodyFontFamily}
                      onChange={(val) =>
                        updateSyllabusTable({ bodyFontFamily: val })
                      }
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">
                        Fonte Mín (pt)
                      </label>
                      <Input
                        type="number"
                        min={6}
                        max={24}
                        value={tbl.fontSizeMin}
                        onChange={(e) =>
                          updateSyllabusTable({
                            fontSizeMin: Math.max(
                              6,
                              Math.min(
                                24,
                                Number.parseFloat(e.target.value) || 8,
                              ),
                            ),
                          })
                        }
                        className="h-9 text-xs font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">
                        Fonte Máx (pt)
                      </label>
                      <Input
                        type="number"
                        min={6}
                        max={24}
                        value={tbl.fontSizeMax}
                        onChange={(e) =>
                          updateSyllabusTable({
                            fontSizeMax: Math.max(
                              6,
                              Math.min(
                                24,
                                Number.parseFloat(e.target.value) || 11,
                              ),
                            ),
                          })
                        }
                        className="h-9 text-xs font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">
                        Cor do Texto
                      </label>
                      <input
                        type="color"
                        value={tbl.textColor}
                        onChange={(e) =>
                          updateSyllabusTable({ textColor: e.target.value })
                        }
                        className="h-9 w-full rounded border border-slate-300 p-0.5 cursor-pointer"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">
                        Cor de Fundo
                      </label>
                      <input
                        type="color"
                        value={tbl.bodyBgColor}
                        onChange={(e) =>
                          updateSyllabusTable({ bodyBgColor: e.target.value })
                        }
                        className="h-9 w-full rounded border border-slate-300 p-0.5 cursor-pointer"
                      />
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-4 text-xs">
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={tbl.typeColumnBold}
                        onChange={(e) =>
                          updateSyllabusTable({
                            typeColumnBold: e.target.checked,
                          })
                        }
                      />
                      Módulos em Negrito
                    </label>
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={tbl.typeColumnUppercase}
                        onChange={(e) =>
                          updateSyllabusTable({
                            typeColumnUppercase: e.target.checked,
                          })
                        }
                      />
                      Módulos Caixa Alta
                    </label>
                  </div>
                </div>
              )}

              {syllabusTab === "footer" && (
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Fonte do Rodapé (TOTAL)
                    </label>
                    <FontSelect
                      value={tbl.footerFontFamily}
                      onChange={(val) =>
                        updateSyllabusTable({ footerFontFamily: val })
                      }
                    />
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">
                        Tamanho (pt)
                      </label>
                      <Input
                        type="number"
                        min={6}
                        max={28}
                        value={tbl.footerFontSize}
                        onChange={(e) =>
                          updateSyllabusTable({
                            footerFontSize: Math.max(
                              6,
                              Math.min(
                                28,
                                Number.parseFloat(e.target.value) || 10,
                              ),
                            ),
                          })
                        }
                        className="h-9 text-xs font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">
                        Fundo
                      </label>
                      <input
                        type="color"
                        value={tbl.footerBgColor}
                        onChange={(e) =>
                          updateSyllabusTable({ footerBgColor: e.target.value })
                        }
                        className="h-9 w-full rounded border border-slate-300 p-0.5 cursor-pointer"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">
                        Texto
                      </label>
                      <input
                        type="color"
                        value={tbl.footerTextColor}
                        onChange={(e) =>
                          updateSyllabusTable({ footerTextColor: e.target.value })
                        }
                        className="h-9 w-full rounded border border-slate-300 p-0.5 cursor-pointer"
                      />
                    </div>
                  </div>
                  <div className="flex items-center gap-4 text-xs">
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={tbl.footerBold}
                        onChange={(e) =>
                          updateSyllabusTable({ footerBold: e.target.checked })
                        }
                      />
                      Negrito
                    </label>
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={tbl.footerUppercase}
                        onChange={(e) =>
                          updateSyllabusTable({
                            footerUppercase: e.target.checked,
                          })
                        }
                      />
                      Caixa Alta
                    </label>
                  </div>
                </div>
              )}

              <p className="text-xs text-slate-500 flex items-center gap-1.5 pt-1">
                <Eye className="h-3.5 w-3.5" />
                Agrupamento automático (rowspan) aplicado no PDF.
              </p>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
