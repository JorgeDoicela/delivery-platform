"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  DriverDispatchMode,
  type TenantHeroSlide,
  type TenantPromoBanner,
  type TenantSocialLink,
  type TenantStorefrontConfigDto,
  type UpdateTenantStorefrontCommand,
} from "@/shared/types/api";
import {
  useCurrentTenantQuery,
  useUpdateTenantStorefrontMutation,
} from "../hooks/useTenantQueries";
import { StorefrontBrandingSection } from "./StorefrontBrandingSection";
import { StorefrontOperationsSection } from "./StorefrontOperationsSection";
import { StorefrontSocialLinksEditor } from "./StorefrontSocialLinksEditor";
import { PaymentQrCodesManager } from "./PaymentQrCodesManager";
import { HeroSlidesEditor } from "./HeroSlidesEditor";
import { PromoBannersEditor } from "./PromoBannersEditor";
import { CheckCircle2, Loader2, AlertTriangle } from "lucide-react";

type ActiveTab = "branding" | "hero" | "promos" | "operations" | "social";

export function StorefrontCustomizerView() {
  const { data: tenant, isLoading: isFetching } = useCurrentTenantQuery();

  if (isFetching || !tenant) {
    return (
      <div className="flex flex-col items-center justify-center h-64 gap-3 text-text-muted">
        <Loader2 className="w-6 h-6 animate-spin text-brand-primary" />
        <span className="text-xs font-bold uppercase tracking-wider font-mono">
          Cargando configuración del Storefront...
        </span>
      </div>
    );
  }

  return <StorefrontCustomizerForm key={tenant.slug} tenant={tenant} />;
}

function StorefrontCustomizerForm({
  tenant,
}: {
  tenant: TenantStorefrontConfigDto;
}) {
  const updateMutation = useUpdateTenantStorefrontMutation();

  const [activeTab, setActiveTab] = useState<ActiveTab>("branding");
  const [formState, setFormState] = useState<UpdateTenantStorefrontCommand>(() => ({
    name: tenant.name,
    tagline: tenant.tagline,
    description: tenant.description,
    heroSubtitle: tenant.heroSubtitle,
    businessName: tenant.businessName,
    taxId: tenant.taxId,
    logoUrl: tenant.logoUrl,
    brandPrimaryColor: tenant.brandPrimaryColor,
    brandPrimaryHoverColor: tenant.brandPrimaryHoverColor,
    brandAccentColor: tenant.brandAccentColor,
    contactPhone: tenant.contactPhone,
    contactEmail: tenant.contactEmail,
    baseDeliveryFee: tenant.baseDeliveryFee,
    enableDelivery: tenant.enableDelivery,
    enableTakeout: tenant.enableTakeout,
    enableDineIn: tenant.enableDineIn,
    acceptsCash: tenant.acceptsCash,
    acceptsBankTransfer: tenant.acceptsBankTransfer,
    acceptsCard: tenant.acceptsCard,
    quickLinksEnabled: tenant.quickLinksEnabled,
    requireCoverageValidation: tenant.requireCoverageValidation ?? true,
    enableKitchenWorkflow: tenant.enableKitchenWorkflow ?? true,
    allowDirectCounterTakeoutDelivery: tenant.allowDirectCounterTakeoutDelivery ?? true,
    driverDispatchMode: tenant.driverDispatchMode ?? DriverDispatchMode.DriverSelfClaim,
    allowDirectCounterDeliveryDispatch: tenant.allowDirectCounterDeliveryDispatch ?? true,
    allowCustomBilling: tenant.allowCustomBilling ?? true,
    enableDynamicDistanceFee: tenant.enableDynamicDistanceFee ?? false,
    baseDeliveryDistanceKm: tenant.baseDeliveryDistanceKm ?? 2.0,
    extraDeliveryFeePerKm: tenant.extraDeliveryFeePerKm ?? 0.5,
    maxDeliveryFee: tenant.maxDeliveryFee ?? null,
    freeDeliveryMinOrderAmount: tenant.freeDeliveryMinOrderAmount ?? null,
    landingLayoutTemplate: tenant.landingLayoutTemplate ?? "asadero-clasico",
    customDomain: tenant.customDomain ?? null,
    metaPixelId: tenant.metaPixelId ?? null,
    applyMetaPixelId: true,
    bankDetails: { ...tenant.bankDetails },
    bankAccounts:
      tenant.bankAccounts && tenant.bankAccounts.length > 0
        ? tenant.bankAccounts.map((a) => ({ ...a }))
        : tenant.bankDetails?.bankName || tenant.bankDetails?.accountNumber
          ? [{ ...tenant.bankDetails }]
          : [],
    heroSlides: [...tenant.heroSlides],
    promotionalBanners: [...tenant.promotionalBanners],
    socialLinks: tenant.socialLinks ? tenant.socialLinks.map((s) => ({ ...s })) : [],
  }));
  const [saveSuccessMessage, setSaveSuccessMessage] = useState<string | null>(
    null
  );

  const handleField = <K extends keyof UpdateTenantStorefrontCommand>(
    key: K,
    value: UpdateTenantStorefrontCommand[K]
  ) => {
    setSaveSuccessMessage(null);
    setFormState((prev) => ({ ...prev, [key]: value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveSuccessMessage(null);

    try {
      await updateMutation.mutateAsync(formState);
      setSaveSuccessMessage(
        "La identidad de marca y la landing page se han actualizado en vivo."
      );
    } catch {
      // El error queda expuesto en updateMutation.error
    }
  };

  return (
    <div className="space-y-6 w-full max-w-6xl mx-auto pb-12">
      <form onSubmit={handleSubmit} className="space-y-6">
      {/* Cabecera de Personalización */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-surface-border gap-4">
        <div>
          <span className="text-[10px] font-mono uppercase tracking-widest text-brand-accent block">
            Motor SaaS Multi-Tenant • Slug: {tenant?.slug}
          </span>
          <h1 className="text-2xl sm:text-3xl font-black uppercase tracking-wide text-text-strong font-display mt-0.5">
            Personalización de Marca & Landing Page
          </h1>
          <p className="text-xs text-text-muted mt-1 leading-relaxed">
            Configura colores, logotipo, carrusel Hero, tarjetas promocionales, tarifas y cuenta bancaria de {formState.name}.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full sm:w-auto">
          <Link
            href={`/${tenant.slug}`}
            className="inline-flex items-center justify-center px-5 py-2.5 rounded-full bg-surface-card hover:bg-surface-card-hover border border-surface-border text-xs font-bold uppercase tracking-wider text-text-strong transition-colors cursor-pointer min-h-[44px] text-center"
          >
            Ver Landing en Vivo
          </Link>

          <button
            type="submit"
            disabled={updateMutation.isPending}
            className="inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-full bg-brand-primary hover:bg-brand-primary-hover text-white text-xs font-black uppercase tracking-wider font-display shadow-lg transition-all active:scale-95 disabled:opacity-50 cursor-pointer min-h-[44px]"
          >
            {updateMutation.isPending && (
              <Loader2 className="w-4 h-4 animate-spin" />
            )}
            <span>Guardar Cambios</span>
          </button>
        </div>
      </div>

      {/* Alertas de Estado */}
      {saveSuccessMessage && (
        <div className="p-4 rounded-2xl bg-status-success/15 border border-status-success/40 text-status-success text-xs flex items-center gap-2.5">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span className="font-bold">{saveSuccessMessage}</span>
        </div>
      )}

      {updateMutation.isError && (
        <div className="p-4 rounded-2xl bg-status-danger/15 border border-status-danger/40 text-status-danger text-xs flex items-center gap-2.5">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>
            {updateMutation.error instanceof Error
              ? updateMutation.error.message
              : "No se pudo guardar la configuración en el servidor."}
          </span>
        </div>
      )}

      {/* Pestañas de Secciones con scroll horizontal táctil */}
      <div className="flex items-center gap-2 border-b border-surface-border pb-3 overflow-x-auto scrollbar-none -mx-2 px-2 sm:mx-0 sm:px-0">
        {(
          [
            ["branding", "1. Identidad & Paleta"],
            ["hero", "2. Carrusel Hero"],
            ["promos", "3. Tarjetas Promos"],
            ["operations", "4. Tarifas & Pagos"],
            ["social", "5. Redes Sociales"],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setActiveTab(key)}
            className={`px-4 py-2.5 rounded-full text-xs font-black uppercase tracking-wider font-display transition-all cursor-pointer shrink-0 whitespace-nowrap min-h-[40px] ${
              activeTab === key
                ? "bg-brand-primary text-white shadow-md"
                : "bg-surface-card text-text-muted hover:text-text-strong hover:bg-surface-card-hover border border-surface-border"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Tab 1: Identidad & Colores */}
      {activeTab === "branding" && (
        <StorefrontBrandingSection
          formState={formState}
          onFieldChange={handleField}
        />
      )}

      {/* Tab 2: Carrusel Hero */}
      {activeTab === "hero" && (
        <HeroSlidesEditor
          slides={formState.heroSlides}
          onChange={(slides: TenantHeroSlide[]) =>
            handleField("heroSlides", slides)
          }
        />
      )}

      {/* Tab 3: Tarjetas Promocionales */}
      {activeTab === "promos" && (
        <PromoBannersEditor
          banners={formState.promotionalBanners}
          onChange={(banners: TenantPromoBanner[]) =>
            handleField("promotionalBanners", banners)
          }
        />
      )}

      {/* Tab 4: Tarifas, Modalidades y Banco */}
      {activeTab === "operations" && (
        <StorefrontOperationsSection
          formState={formState}
          onFieldChange={handleField}
        />
      )}

      {/* Tab 5: Redes Sociales Oficiales */}
      {activeTab === "social" && (
        <StorefrontSocialLinksEditor
          links={formState.socialLinks ?? []}
          onChange={(links: TenantSocialLink[]) =>
            handleField("socialLinks", links)
          }
        />
      )}
      </form>

      {/* Gestor independiente de Códigos QR Multi-Sucursal (fuera del form principal para evitar formularios anidados) */}
      {activeTab === "operations" && (
        <PaymentQrCodesManager
          tenantSlug={tenant.slug}
          branches={tenant.branches}
          defaultAccountHolder={formState.businessName || formState.name}
        />
      )}
    </div>
  );
}
