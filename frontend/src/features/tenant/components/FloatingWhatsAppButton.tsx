"use client";

import React, { useMemo } from "react";
import { usePathname } from "next/navigation";
import { useCurrentTenantQuery } from "../hooks/useTenantQueries";
import { useCartStore } from "@/features/cart";
import { trackActiveTenantMetaEvent } from "@/shared/lib/meta-pixel";
import { WhatsAppIcon } from "@/shared/components/WhatsAppIcon";

export function formatWhatsAppBrandName(
  name?: string | null,
  tagline?: string | null
): string {
  const cleanName = name?.trim() || "Restaurante";
  const cleanTagline = tagline?.trim();
  if (
    cleanTagline &&
    !/[&,|]/.test(cleanTagline) &&
    cleanTagline.split(/\s+/).length <= 2 &&
    !cleanName.toLowerCase().includes(cleanTagline.toLowerCase())
  ) {
    return `${cleanTagline} ${cleanName}`;
  }
  return cleanName;
}

export function buildWhatsAppUrl(
  phone?: string | null,
  brandName?: string | null,
  tagline?: string | null
): string | null {
  if (!phone) return null;
  let digits = phone.replace(/\D/g, "");
  if (!digits) return null;
  if (digits.startsWith("0")) {
    digits = "593" + digits.slice(1);
  } else if (!digits.startsWith("593") && digits.length === 9) {
    digits = "593" + digits;
  }
  const displayName = formatWhatsAppBrandName(brandName, tagline);
  const text = `¡Hola ${displayName}! Vengo desde su página web y tengo una consulta sobre un pedido.`;
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

interface FloatingWhatsAppButtonProps {
  isEmbedded?: boolean;
}

export function FloatingWhatsAppButton({ isEmbedded = false }: FloatingWhatsAppButtonProps = {}) {
  const pathname = usePathname() || "";
  const { data: tenant } = useCurrentTenantQuery();
  const branchId = useCartStore((s) => s.branchId);

  const isAuthRoute = /(?:^|\/)(login|registro|register|auth)(?:\/|$)/i.test(pathname);

  const phone = tenant?.contactPhone || tenant?.branches?.[0]?.phone;
  const displayName = formatWhatsAppBrandName(tenant?.name, tenant?.tagline);

  const whatsappHref = useMemo(
    () => buildWhatsAppUrl(phone, tenant?.name, tenant?.tagline),
    [phone, tenant?.name, tenant?.tagline]
  );

  if (!whatsappHref || isAuthRoute) return null;

  const buttonElement = (
    <a
      href={whatsappHref}
      target="_blank"
      rel="noopener noreferrer"
      onClick={() => trackActiveTenantMetaEvent(tenant, branchId, "Contact")}
      aria-label={`Chatear por WhatsApp con ${displayName}`}
      title={`Chatear por WhatsApp con ${displayName}`}
      className="group flex items-center justify-center w-12 h-12 sm:w-14 sm:h-14 bg-[#25D366] hover:bg-[#20ba5a] text-white rounded-full shadow-lg hover:shadow-2xl hover:scale-110 active:scale-95 transition-all duration-300 focus:outline-hidden focus:ring-4 focus:ring-[#25D366]/40 cursor-pointer shrink-0"
    >
      <WhatsAppIcon className="w-6 h-6 sm:w-7 sm:h-7" />
    </a>
  );

  if (isEmbedded) {
    return buttonElement;
  }

  return (
    <aside
      aria-label="Contacto por WhatsApp"
      className="fixed bottom-[56px] right-3 sm:bottom-6 sm:right-6 z-40 select-none print:hidden"
    >
      {buttonElement}
    </aside>
  );
}

