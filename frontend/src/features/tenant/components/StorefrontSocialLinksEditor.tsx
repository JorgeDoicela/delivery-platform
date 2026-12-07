"use client";

import React from "react";
import { Plus, Trash2, Globe } from "lucide-react";
import type { SocialPlatform, TenantSocialLink } from "@/shared/types/api";

interface StorefrontSocialLinksEditorProps {
  links: TenantSocialLink[];
  onChange: (links: TenantSocialLink[]) => void;
}

const PLATFORM_OPTIONS: { value: SocialPlatform; label: string; placeholder: string }[] = [
  { value: "tiktok", label: "TikTok", placeholder: "https://www.tiktok.com/@marca" },
  { value: "facebook", label: "Facebook", placeholder: "https://www.facebook.com/marca" },
  { value: "instagram", label: "Instagram", placeholder: "https://www.instagram.com/marca" },
  { value: "youtube", label: "YouTube", placeholder: "https://www.youtube.com/@marca" },
  { value: "x", label: "X (Twitter)", placeholder: "https://x.com/marca" },
  { value: "website", label: "Sitio Web", placeholder: "https://www.marca.com" },
];

export function StorefrontSocialLinksEditor({
  links,
  onChange,
}: StorefrontSocialLinksEditorProps) {
  const handleAdd = () => {
    onChange([
      ...links,
      {
        platform: "instagram",
        url: "",
        label: "Instagram",
        handle: "",
        isActive: true,
      },
    ]);
  };

  const handleUpdate = (
    index: number,
    patch: Partial<TenantSocialLink>
  ) => {
    const next = links.map((item, idx) =>
      idx === index ? { ...item, ...patch } : item
    );
    onChange(next);
  };

  const handleRemove = (index: number) => {
    onChange(links.filter((_, idx) => idx !== index));
  };

  return (
    <section className="bg-surface-dark-card border border-surface-dark-border rounded-3xl p-5 sm:p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-surface-dark-border">
        <div>
          <span className="text-[10px] font-mono uppercase tracking-widest text-brand-accent block">
            Canales Digitales de Marca
          </span>
          <h2 className="text-lg sm:text-xl font-black uppercase tracking-wide text-text-inverse-strong font-display">
            Redes Sociales Oficiales
          </h2>
          <p className="text-xs text-text-inverse-muted mt-0.5">
            Se muestran en una sección dedicada de la landing del restaurante (salvo que una sucursal defina un override propio).
          </p>
        </div>

        <button
          type="button"
          onClick={handleAdd}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full bg-brand-primary hover:bg-brand-primary-hover text-white text-xs font-black uppercase tracking-wider font-display transition-colors cursor-pointer min-h-[44px] shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Agregar Red Social</span>
        </button>
      </div>

      {links.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-surface-dark-border p-6 text-center space-y-2">
          <Globe className="w-6 h-6 text-text-inverse-muted mx-auto" />
          <p className="text-xs text-text-inverse-muted">
            No hay redes sociales configuradas para esta marca.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {links.map((item, index) => {
            const meta =
              PLATFORM_OPTIONS.find((p) => p.value === item.platform) ??
              PLATFORM_OPTIONS[0];

            return (
              <div
                key={`social-${index}`}
                className="rounded-2xl bg-surface-dark border border-surface-dark-border p-4 space-y-3"
              >
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                  <div className="sm:col-span-3 space-y-1">
                    <label className="text-[11px] font-bold uppercase tracking-wider text-text-inverse-muted block">
                      Plataforma
                    </label>
                    <select
                      value={item.platform}
                      onChange={(e) => {
                        const nextPlatform = e.target.value as SocialPlatform;
                        const opt = PLATFORM_OPTIONS.find(
                          (o) => o.value === nextPlatform
                        );
                        handleUpdate(index, {
                          platform: nextPlatform,
                          label: opt?.label ?? item.label,
                        });
                      }}
                      className="w-full min-h-[44px] px-3 rounded-xl bg-surface-dark-card border border-surface-dark-border text-xs text-text-inverse-strong focus:outline-none focus:ring-2 focus:ring-brand-primary"
                    >
                      {PLATFORM_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="sm:col-span-3 space-y-1">
                    <label className="text-[11px] font-bold uppercase tracking-wider text-text-inverse-muted block">
                      Usuario / Handle
                    </label>
                    <input
                      type="text"
                      value={item.handle ?? ""}
                      onChange={(e) =>
                        handleUpdate(index, { handle: e.target.value })
                      }
                      placeholder="@asaderolagranjita"
                      className="w-full min-h-[44px] px-3 rounded-xl bg-surface-dark-card border border-surface-dark-border text-xs text-text-inverse-strong focus:outline-none focus:ring-2 focus:ring-brand-primary"
                    />
                  </div>

                  <div className="sm:col-span-6 space-y-1">
                    <label className="text-[11px] font-bold uppercase tracking-wider text-text-inverse-muted block">
                      URL Oficial (https://)
                    </label>
                    <input
                      type="url"
                      value={item.url}
                      onChange={(e) =>
                        handleUpdate(index, { url: e.target.value })
                      }
                      placeholder={meta.placeholder}
                      className="w-full min-h-[44px] px-3 rounded-xl bg-surface-dark-card border border-surface-dark-border text-xs text-text-inverse-strong focus:outline-none focus:ring-2 focus:ring-brand-primary"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-surface-dark-border/60">
                  <label className="inline-flex items-center gap-2 text-xs text-text-inverse-base cursor-pointer">
                    <input
                      type="checkbox"
                      checked={item.isActive}
                      onChange={(e) =>
                        handleUpdate(index, { isActive: e.target.checked })
                      }
                      className="rounded border-surface-dark-border text-brand-primary focus:ring-brand-primary"
                    />
                    <span>Visible en Landing</span>
                  </label>

                  <button
                    type="button"
                    onClick={() => handleRemove(index)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold text-status-danger hover:bg-surface-dark-hover transition-colors cursor-pointer min-h-[36px]"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Eliminar</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
