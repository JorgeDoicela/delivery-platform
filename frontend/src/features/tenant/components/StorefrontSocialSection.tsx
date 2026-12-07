"use client";

import React from "react";
import { ArrowUpRight, Globe } from "lucide-react";
import type {
  TenantBranchSummaryDto,
  TenantSocialLink,
  TenantStorefrontConfigDto,
} from "@/shared/types/api";

interface StorefrontSocialSectionProps {
  tenant: TenantStorefrontConfigDto | null | undefined;
  activeBranch?: TenantBranchSummaryDto | null;
  variant?: "light" | "dark";
}

function resolvePlatformLabel(platform: string, customLabel?: string | null): string {
  if (customLabel?.trim()) return customLabel.trim();
  switch (platform.toLowerCase()) {
    case "tiktok":
      return "TikTok";
    case "facebook":
      return "Facebook";
    case "instagram":
      return "Instagram";
    case "youtube":
      return "YouTube";
    case "x":
      return "X";
    default:
      return "Sitio Web";
  }
}

function resolvePlatformActionText(platform: string): string {
  switch (platform.toLowerCase()) {
    case "tiktok":
      return "Ver videos";
    case "facebook":
      return "Seguir página";
    case "instagram":
      return "Ver perfil";
    case "youtube":
      return "Ver canal";
    default:
      return "Visitar";
  }
}

function SocialPlatformIcon({
  platform,
  className = "w-5 h-5",
}: {
  platform: string;
  className?: string;
}) {
  switch (platform.toLowerCase()) {
    case "tiktok":
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-2.88 2.5 2.89 2.89 0 0 1-2.89-2.89 2.89 2.89 0 0 1 2.89-2.89c.28 0 .54.04.79.1v-3.5a6.37 6.37 0 0 0-.79-.05A6.34 6.34 0 0 0 3.15 15a6.34 6.34 0 0 0 6.34 6.34 6.34 6.34 0 0 0 6.34-6.34V8.87a8.16 8.16 0 0 0 4.76 1.52v-3.4a4.85 4.85 0 0 1-1-.3Z" />
        </svg>
      );
    case "facebook":
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M13.5 22v-8.25h2.77l.41-3.22H13.5V8.48c0-.93.26-1.57 1.6-1.57h1.71V4.03c-.3-.04-1.32-.13-2.5-.13-2.48 0-4.18 1.51-4.18 4.3v2.33H7.32v3.22h2.81V22h3.37Z" />
        </svg>
      );
    case "instagram":
      return (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={className}
          aria-hidden="true"
        >
          <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
          <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
          <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
        </svg>
      );
    case "youtube":
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814ZM9.545 15.568V8.432L15.818 12l-6.273 3.568Z" />
        </svg>
      );
    case "x":
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231Zm-1.161 17.52h1.833L7.084 4.126H5.117Z" />
        </svg>
      );
    default:
      return <Globe className={className} aria-hidden="true" />;
  }
}

export function resolveEffectiveSocialLinks(
  tenant: TenantStorefrontConfigDto | null | undefined,
  activeBranch?: TenantBranchSummaryDto | null
): TenantSocialLink[] {
  const source =
    activeBranch?.socialLinks && activeBranch.socialLinks.length > 0
      ? activeBranch.socialLinks
      : tenant?.socialLinks ?? [];

  return source.filter((item) => item.isActive && Boolean(item.url?.trim()));
}

export function StorefrontSocialSection({
  tenant,
  activeBranch,
  variant = "light",
}: StorefrontSocialSectionProps) {
  const links = resolveEffectiveSocialLinks(tenant, activeBranch);

  if (links.length === 0) {
    return null;
  }

  const isDark = variant === "dark";
  const brandDisplay =
    tenant?.tagline &&
    !/[&,|]/.test(tenant.tagline) &&
    tenant.tagline.split(/\s+/).length <= 2 &&
    !tenant.name?.toLowerCase().includes(tenant.tagline.toLowerCase())
      ? `${tenant.tagline} ${tenant.name}`
      : tenant?.name || "Nuestro Restaurante";

  return (
    <section
      id="redes-sociales"
      aria-label={`Redes sociales oficiales de ${brandDisplay}`}
      className="max-w-[1240px] mx-auto w-full space-y-5 sm:space-y-6"
    >
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 text-center sm:text-left">
        <div>
          <span
            className={`text-[11px] font-bold uppercase tracking-widest block mb-1 ${
              isDark ? "text-emerald-400" : "text-brand-primary"
            }`}
          >
            Canales Oficiales
          </span>
          <h3
            className={`text-2xl sm:text-4xl font-black uppercase tracking-wide font-display ${
              isDark ? "text-white" : "text-neutral-900"
            }`}
          >
            Síguenos en Redes Sociales
          </h3>
        </div>
        <p
          className={`text-xs sm:text-sm max-w-md ${
            isDark ? "text-neutral-400" : "text-neutral-600"
          }`}
        >
          Promociones del día, detrás de brasas y novedades directas de {brandDisplay}
          {activeBranch?.socialLinks && activeBranch.socialLinks.length > 0
            ? ` • Sucursal ${activeBranch.name}`
            : ""}
          .
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
        {links.map((item) => {
          const label = resolvePlatformLabel(item.platform, item.label);
          const actionText = resolvePlatformActionText(item.platform);

          return (
            <a
              key={`${item.platform}-${item.url}`}
              href={item.url}
              target="_blank"
              rel="noopener noreferrer"
              className={`group flex items-center justify-between gap-4 rounded-3xl p-5 transition-all duration-200 active:scale-[0.99] min-h-[76px] border ${
                isDark
                  ? "bg-neutral-900 border-neutral-800 hover:border-neutral-700 hover:bg-neutral-800/80 text-white"
                  : "bg-white border-neutral-200 hover:border-neutral-300 shadow-xs hover:shadow-md text-neutral-900"
              }`}
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <span
                  className={`flex items-center justify-center w-11 h-11 rounded-2xl shrink-0 border transition-colors ${
                    isDark
                      ? "bg-neutral-950 border-neutral-800 text-white group-hover:border-emerald-500/40 group-hover:text-emerald-400"
                      : "bg-neutral-50 border-neutral-200 text-neutral-900 group-hover:border-neutral-300 group-hover:text-brand-primary"
                  }`}
                >
                  <SocialPlatformIcon platform={item.platform} className="w-5 h-5" />
                </span>

                <div className="min-w-0">
                  <p
                    className={`font-display font-black text-lg uppercase tracking-wide leading-tight ${
                      isDark ? "text-white" : "text-neutral-900"
                    }`}
                  >
                    {label}
                  </p>
                  <p
                    className={`text-xs truncate ${
                      isDark ? "text-neutral-400" : "text-neutral-600"
                    }`}
                  >
                    {item.handle?.trim() || brandDisplay}
                  </p>
                </div>
              </div>

              <span
                className={`inline-flex items-center gap-1 px-3.5 py-2 rounded-full text-[11px] font-bold uppercase tracking-wider font-display shrink-0 transition-colors min-h-[36px] ${
                  isDark
                    ? "bg-neutral-800 text-white group-hover:bg-emerald-600"
                    : "bg-neutral-100 text-neutral-900 group-hover:bg-brand-primary group-hover:text-white"
                }`}
              >
                <span>{actionText}</span>
                <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
              </span>
            </a>
          );
        })}
      </div>
    </section>
  );
}
