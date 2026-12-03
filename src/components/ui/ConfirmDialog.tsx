"use client";

import React, { useEffect, useState } from "react";
import { AlertTriangle, X } from "lucide-react";
import { Button, Input } from "@/components/ui/primitives";

export interface ConfirmDialogProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => Promise<void> | void;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  confirmText?: string;
  confirmPlaceholder?: string;
  loading?: boolean;
  disabled?: boolean;
  children?: React.ReactNode;
}

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = "Confirmar Exclusão",
  cancelLabel = "Cancelar",
  confirmText,
  confirmPlaceholder,
  loading = false,
  disabled = false,
  children,
}: ConfirmDialogProps) {
  const [typedText, setTypedText] = useState("");

  useEffect(() => {
    if (open) {
      setTypedText("");
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && !loading) {
        onClose();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, loading, onClose]);

  if (!open) return null;

  const needsTypedMatch = Boolean(confirmText && confirmText.length > 0);
  const typedMatches = !needsTypedMatch || typedText.trim() === confirmText;
  const confirmDisabled = loading || disabled || !typedMatches;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (confirmDisabled) return;
    await onConfirm();
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#202224]/50 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
      onClick={() => {
        if (!loading) onClose();
      }}
    >
      <div
        className="w-full max-w-md rounded-[14px] border border-[#E8E8E8] bg-white p-5 sm:p-6 shadow-[0_20px_60px_rgba(0,0,0,0.18)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-[#EF3826]/10 text-[#EF3826]">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2
                id="confirm-dialog-title"
                className="text-base sm:text-lg font-bold text-[#202224] break-words"
              >
                {title}
              </h2>
              <p className="mt-1 text-xs sm:text-sm text-[#606060] break-words leading-relaxed">
                {description}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={loading}
            onClick={onClose}
            aria-label="Fechar janela de confirmação"
            className="rounded-lg p-1.5 text-[#606060] hover:bg-[#F5F6FA] hover:text-[#202224] disabled:opacity-50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {children}

          {needsTypedMatch && (
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-[#202224]">
                Digite{" "}
                <span className="font-mono text-[#EF3826] select-all">
                  {confirmText}
                </span>{" "}
                para confirmar
              </label>
              <Input
                value={typedText}
                onChange={(e) => setTypedText(e.target.value)}
                placeholder={confirmPlaceholder || confirmText}
                disabled={loading}
                autoFocus
              />
            </div>
          )}

          <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={loading}
              className="w-full sm:w-auto"
            >
              {cancelLabel}
            </Button>
            <Button
              type="submit"
              variant="danger"
              disabled={confirmDisabled}
              className="w-full sm:w-auto"
            >
              {loading ? "Processando..." : confirmLabel}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}

