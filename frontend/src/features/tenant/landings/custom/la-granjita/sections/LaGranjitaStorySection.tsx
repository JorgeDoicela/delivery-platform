"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { ScrollReveal } from "@/shared/components/ScrollReveal";
import { useTenantRoutes } from "@/shared/lib/tenant-routing";
import type { TenantLandingProps } from "@/features/tenant/landings/types";

interface StoryBand {
  id: string;
  title: string;
  description: string;
  ctaLabel: string;
  imageSrc: string;
  imageAlt: string;
  enterFrom: "left" | "right";
}

interface CinematicStoryBandProps {
  band: StoryBand;
  menuHref: string;
}

function CinematicStoryBand({ band, menuHref }: CinematicStoryBandProps) {
  const bandRef = useRef<HTMLDivElement | null>(null);
  const [isRevealed, setIsRevealed] = useState(false);

  useEffect(() => {
    const node = bandRef.current;
    if (!node) return;

    const prefersReducedMotion =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (prefersReducedMotion || typeof IntersectionObserver === "undefined") {
      const frameId = requestAnimationFrame(() => setIsRevealed(true));
      return () => cancelAnimationFrame(frameId);
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting && entry.intersectionRatio >= 0.18) {
            setIsRevealed(true);
          } else if (!entry.isIntersecting) {
            setIsRevealed(false);
          }
        }
      },
      {
        threshold: [0, 0.18],
      }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const isFromRight = band.enterFrom === "right";
  const hiddenClipPath = isFromRight
    ? "inset(0 0 0 100%)"
    : "inset(0 100% 0 0)";
  const textHiddenShift = isFromRight ? "translate-x-12" : "-translate-x-12";

  return (
    <div ref={bandRef} className="w-full overflow-x-clip">
      <article
        style={{
          clipPath: isRevealed ? "inset(0 0 0 0)" : hiddenClipPath,
          transition:
            "clip-path 1150ms cubic-bezier(0.22, 1, 0.36, 1), opacity 650ms ease-out",
        }}
        className={`relative w-full min-h-[500px] sm:min-h-[580px] lg:min-h-[660px] flex items-center bg-neutral-950 overflow-hidden will-change-[clip-path,opacity] motion-reduce:transition-none ${
          isRevealed ? "opacity-100" : "opacity-0"
        }`}
      >
        {/* Fotografía con sutil retroceso de cámara cinematográfico (zoom-out) */}
        <Image
          src={band.imageSrc}
          alt={band.imageAlt}
          fill
          sizes="100vw"
          className={`object-cover transition-transform duration-[1400ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none motion-reduce:transform-none ${
            isRevealed
              ? "scale-100"
              : isFromRight
              ? "scale-110 translate-x-6"
              : "scale-110 -translate-x-6"
          }`}
        />

        {/* Degradado direccional de alto contraste */}
        <div
          aria-hidden="true"
          className={
            isFromRight
              ? "absolute inset-0 bg-gradient-to-l from-black/90 via-black/65 to-black/20"
              : "absolute inset-0 bg-gradient-to-r from-black/90 via-black/65 to-black/20"
          }
        />

        {/* Contenido con entrada escalonada desde el mismo lado */}
        <div className="relative z-10 w-full max-w-[1280px] mx-auto px-5 sm:px-10 lg:px-14 py-12 sm:py-16">
          <div
            className={
              isFromRight
                ? "ml-auto max-w-lg text-left lg:text-right space-y-4"
                : "mr-auto max-w-lg text-left space-y-4"
            }
          >
            <h3
              style={{ transitionDelay: isRevealed ? "220ms" : "0ms" }}
              className={`font-display font-black text-4xl sm:text-5xl lg:text-6xl text-white uppercase tracking-tight leading-[1.02] drop-shadow-md transition-[transform,opacity] duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none motion-reduce:transform-none ${
                isRevealed
                  ? "opacity-100 translate-x-0"
                  : `opacity-0 ${textHiddenShift}`
              }`}
            >
              {band.title}
            </h3>

            <p
              style={{ transitionDelay: isRevealed ? "340ms" : "0ms" }}
              className={`text-sm sm:text-base text-white/90 leading-relaxed font-medium transition-[transform,opacity] duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none motion-reduce:transform-none ${
                isRevealed
                  ? "opacity-100 translate-x-0"
                  : `opacity-0 ${textHiddenShift}`
              }`}
            >
              {band.description}
            </p>

            <div
              style={{ transitionDelay: isRevealed ? "460ms" : "0ms" }}
              className={`pt-1 transition-[transform,opacity] duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none motion-reduce:transform-none ${
                isRevealed
                  ? "opacity-100 translate-x-0"
                  : `opacity-0 ${textHiddenShift}`
              }`}
            >
              <Link
                href={menuHref}
                className="inline-flex items-center justify-center min-h-[46px] px-8 py-3 rounded-full bg-brand-primary hover:bg-brand-primary-hover text-white font-display font-black text-xs sm:text-sm uppercase tracking-wider shadow-xl transition-all active:scale-95 focus-visible:ring-2 focus-visible:ring-white focus:outline-none"
              >
                {band.ctaLabel}
              </Link>
            </div>
          </div>
        </div>
      </article>
    </div>
  );
}

export function LaGranjitaStorySection({ tenant, activeBranch }: TenantLandingProps) {
  const routes = useTenantRoutes(tenant?.slug);
  const branchName = activeBranch?.name ?? "Guamaní";
  const scheduleLabel =
    activeBranch?.openingTime && activeBranch?.closingTime
      ? `${activeBranch.openingTime} a ${activeBranch.closingTime}`
      : "11:30 a 21:30";

  const bands: StoryBand[] = [
    {
      id: "pollo-asado",
      title: "POLLO ASADO RECIÉN SALIDO DEL HORNO",
      description:
        "Pollo asado bien dorado y jugoso, preparado todos los días en nuestro asadero de Guamaní con el sabor tradicional ecuatoriano.",
      ctaLabel: "VER POLLOS",
      imageSrc: "/images/tenants/la-granjita/story/marinado-brasa.webp",
      imageAlt: "Pollo entero asado recién salido del horno en Asadero La Granjita",
      enterFrom: "left",
    },
    {
      id: "guarniciones-mesa",
      title: "ACOMPAÑAMIENTOS CALIENTES AL MOMENTO",
      description:
        "Papas fritas calientes, arroz blanco, menestra casera, consomé, ensalada fresca y salsas para acompañar tu pollo como prefieras.",
      ctaLabel: "VER MENÚ",
      imageSrc: "/images/tenants/la-granjita/story/guarniciones-mesa.webp",
      imageAlt: "Papas fritas, ensalada fresca y pollo asado recién servido",
      enterFrom: "right",
    },
    {
      id: "entrega-familiar",
      title: "DEL ASADERO A TU MESA",
      description: `Pide directo en ${branchName} sin intermediarios: para servirte en el local, retirar para llevar o recibir a domicilio de ${scheduleLabel}.`,
      ctaLabel: "PEDIR AHORA",
      imageSrc: "/images/tenants/la-granjita/story/entrega-familiar.webp",
      imageAlt: "Pollo asado listo para compartir en familia en Ecuador",
      enterFrom: "left",
    },
  ];

  const menuHref = routes.getCatalogHref();

  return (
    <section
      aria-labelledby="la-granjita-story-heading"
      className="w-full overflow-x-clip space-y-5 sm:space-y-7"
    >
      <div className="max-w-[1240px] mx-auto px-4 sm:px-8 lg:px-12 pt-2">
        <ScrollReveal direction="up">
          <h2
            id="la-granjita-story-heading"
            className="font-display font-black text-3xl sm:text-4xl lg:text-5xl text-text-strong uppercase tracking-wide leading-[1.05]"
          >
            EL SABOR DE LA GRANJITA
          </h2>
        </ScrollReveal>
      </div>

      <div className="w-full bg-neutral-950 overflow-x-clip">
        {bands.map((band) => (
          <CinematicStoryBand key={band.id} band={band} menuHref={menuHref} />
        ))}
      </div>
    </section>
  );
}
