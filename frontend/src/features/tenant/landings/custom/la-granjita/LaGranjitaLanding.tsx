"use client";

import React from "react";
import {
  CatalogHero,
  OrderModeSelector,
  PopularProductsSection,
} from "@/features/catalog";
import { StorefrontBranchShowcase, StorefrontSocialSection } from "@/features/tenant";
import type { TenantLandingProps } from "@/features/tenant/landings/types";
import { LaGranjitaStorySection } from "./sections/LaGranjitaStorySection";

export default function LaGranjitaLanding({
  tenant,
  activeBranch,
}: TenantLandingProps) {
  return (
    <div className="w-full pb-4 sm:pb-12 space-y-8 sm:space-y-14 overflow-x-clip">
      {/* 1. Hero Slider Panorámico */}
      <CatalogHero tenant={tenant} />

      <div className="w-full px-3.5 sm:px-8 lg:px-12 space-y-10 sm:space-y-16 md:space-y-20">
        {/* 2. Selector de Modalidad (Delivery / Salón / Takeout) */}
        <OrderModeSelector />

        {/* 3. Platos Más Pedidos y Populares */}
        <section id="catalogo" className="max-w-[1240px] mx-auto w-full">
          <PopularProductsSection tenantSlug={tenant?.slug} limit={8} />
        </section>
      </div>

      {/* 4. Sección Narrativa Full-Bleed (100% horizontal con barrido alternado Izquierda <-> Derecha) */}
      <LaGranjitaStorySection tenant={tenant} activeBranch={activeBranch} />

      <div className="w-full px-3.5 sm:px-8 lg:px-12 space-y-10 sm:space-y-16 md:space-y-20">
        {/* 5. Información de Sucursal y Cobertura */}
        <StorefrontBranchShowcase tenant={tenant} />

        {/* 6. Redes Sociales Oficiales por Marca y Sucursal */}
        <StorefrontSocialSection tenant={tenant} activeBranch={activeBranch} />
      </div>
    </div>
  );
}
