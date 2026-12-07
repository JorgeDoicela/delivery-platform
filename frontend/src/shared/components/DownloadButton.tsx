"use client";

import React, { useState, useEffect, useRef } from "react";
import { Download, Loader2, Check, AlertCircle } from "lucide-react";
import { cn } from "@/shared/lib/utils";
import { downloadFile, type DownloadFileResult } from "@/shared/lib/download-file";

export type DownloadButtonVariant = "primary" | "secondary" | "ghost";
export type DownloadButtonSize = "sm" | "md";
type DownloadStatus = "idle" | "loading" | "success" | "error";

export interface DownloadButtonProps {
  url: string;
  fileName?: string;
  fallbackExtension?: string;
  label?: string;
  loadingLabel?: string;
  successLabel?: string;
  errorLabel?: string;
  variant?: DownloadButtonVariant;
  size?: DownloadButtonSize;
  fullWidth?: boolean;
  disabled?: boolean;
  className?: string;
  ariaLabel?: string;
  onSuccess?: (result: DownloadFileResult) => void;
  onError?: (error: string) => void;
}

const VARIANT_CLASSES: Record<DownloadButtonVariant, string> = {
  primary:
    "bg-brand-primary hover:bg-brand-primary-hover active:scale-95 text-white font-display font-black uppercase tracking-wider",
  secondary:
    "bg-surface-card hover:bg-surface-card-hover border border-surface-border font-bold text-text-strong",
  ghost:
    "bg-transparent hover:bg-surface-card-hover font-bold text-text-strong",
};

const SIZE_CLASSES: Record<DownloadButtonSize, string> = {
  sm: "min-h-[34px] px-3.5 py-1 text-[11px] gap-1.5",
  md: "min-h-[46px] px-5 py-2.5 text-xs gap-2",
};

export function DownloadButton({
  url,
  fileName,
  fallbackExtension = "png",
  label = "Descargar",
  loadingLabel = "Descargando...",
  successLabel = "Descargado",
  errorLabel = "Reintentar",
  variant = "secondary",
  size = "sm",
  fullWidth = false,
  disabled = false,
  className,
  ariaLabel,
  onSuccess,
  onError,
}: DownloadButtonProps) {
  const [status, setStatus] = useState<DownloadStatus>("idle");
  const resetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (resetTimerRef.current) {
        clearTimeout(resetTimerRef.current);
      }
    };
  }, []);

  const scheduleReset = () => {
    if (resetTimerRef.current) {
      clearTimeout(resetTimerRef.current);
    }
    resetTimerRef.current = setTimeout(() => {
      setStatus("idle");
    }, 2000);
  };

  const handleClick = async () => {
    if (disabled || status === "loading" || !url.trim()) {
      return;
    }

    setStatus("loading");
    const result = await downloadFile({ url, fileName, fallbackExtension });

    if (result.ok) {
      setStatus("success");
      onSuccess?.(result);
      scheduleReset();
    } else {
      setStatus("error");
      onError?.(result.error ?? "No se pudo descargar el archivo.");
      scheduleReset();
    }
  };

  const iconSizeClass = size === "sm" ? "w-3.5 h-3.5" : "w-4 h-4";
  const iconAccentClass =
    variant === "primary"
      ? "text-white"
      : status === "success"
        ? "text-emerald-600 dark:text-emerald-400"
        : status === "error"
          ? "text-red-500"
          : "text-brand-primary";

  const currentLabel =
    status === "loading"
      ? loadingLabel
      : status === "success"
        ? successLabel
        : status === "error"
          ? errorLabel
          : label;

  const isDisabled = disabled || status === "loading" || !url.trim();

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={isDisabled}
      aria-busy={status === "loading"}
      aria-label={ariaLabel ?? currentLabel}
      className={cn(
        "inline-flex items-center justify-center rounded-full transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed",
        VARIANT_CLASSES[variant],
        SIZE_CLASSES[size],
        fullWidth && "w-full",
        className
      )}
    >
      {status === "loading" ? (
        <Loader2 className={cn(iconSizeClass, iconAccentClass, "animate-spin shrink-0")} />
      ) : status === "success" ? (
        <Check className={cn(iconSizeClass, iconAccentClass, "shrink-0")} />
      ) : status === "error" ? (
        <AlertCircle className={cn(iconSizeClass, iconAccentClass, "shrink-0")} />
      ) : (
        <Download className={cn(iconSizeClass, iconAccentClass, "shrink-0")} />
      )}
      <span>{currentLabel}</span>
    </button>
  );
}
