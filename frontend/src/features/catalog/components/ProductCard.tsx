"use client";

import React, { useMemo, useState } from "react";
import Image from "next/image";
import type { MenuProductDto } from "@/shared/types/api";
import { useCartStore } from "@/features/cart";
import { useIsMounted } from "@/shared/hooks/useIsMounted";
import { formatCurrency } from "@/shared/lib/utils";
import { trackCurrentStorefrontMetaEvent } from "@/shared/lib/meta-pixel";
import { ModifierModal } from "./ModifierModal";
import { Minus, Plus, Trash2 } from "lucide-react";

interface ProductCardProps {
  product: MenuProductDto;
  priority?: boolean;
}

const MAX_INLINE_QUANTITY = 20;

export function hasSelectableModifiers(product: MenuProductDto): boolean {
  return (product.modifierGroups ?? []).some((group) =>
    group.options.some(
      (opt) =>
        opt.isAvailable !== false &&
        !opt.name.trim().toLowerCase().startsWith("sin ")
    )
  );
}

export const ProductCard = React.memo(function ProductCard({
  product,
  priority = false,
}: ProductCardProps) {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const isMounted = useIsMounted();

  const items = useCartStore((s) => s.items);
  const addItem = useCartStore((s) => s.addItem);
  const updateQuantity = useCartStore((s) => s.updateQuantity);

  const hasModifiers = useMemo(() => hasSelectableModifiers(product), [product]);
  const plainCartItemId = `${product.id}_`;

  const { plainQuantity, totalQuantity } = useMemo(() => {
    if (!isMounted) {
      return { plainQuantity: 0, totalQuantity: 0 };
    }
    let plain = 0;
    let total = 0;
    for (const item of items) {
      if (item.productId === product.id) {
        total += item.quantity;
        if (item.cartItemId === plainCartItemId) {
          plain += item.quantity;
        }
      }
    }
    return { plainQuantity: plain, totalQuantity: total };
  }, [isMounted, items, product.id, plainCartItemId]);

  // Fallback seguro a imagen de producto por defecto si no viene definida
  const displayImage = product.imageUrl || "/images/shared/placeholders/dish-default.webp";

  const handleDirectAdd = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (hasModifiers) {
      setIsModalOpen(true);
      return;
    }

    addItem({
      productId: product.id,
      name: product.name,
      unitPrice: product.basePrice,
      imageUrl: product.imageUrl,
      quantity: 1,
      selectedModifiers: [],
    });

    trackCurrentStorefrontMetaEvent("AddToCart", {
      value: Number(product.basePrice.toFixed(2)),
      content_name: product.name,
      content_category: product.category,
      content_ids: [String(product.id)],
      content_type: "product",
      num_items: 1,
    });
  };

  const handleDecrement = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    updateQuantity(plainCartItemId, -1);
  };

  const handleIncrement = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (plainQuantity >= MAX_INLINE_QUANTITY) return;
    updateQuantity(plainCartItemId, 1);
  };

  const isInCart = totalQuantity > 0;

  return (
    <>
      <div
        role="button"
        tabIndex={0}
        onClick={() => setIsModalOpen(true)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            setIsModalOpen(true);
          }
        }}
        aria-label={`Ver detalles de ${product.name}`}
        className={`group relative flex flex-col justify-between bg-surface-card rounded-2xl sm:rounded-3xl border overflow-hidden shadow-xs hover:shadow-xl transition-all duration-300 cursor-pointer text-left focus:outline-hidden focus:ring-2 focus:ring-brand-primary ${
          isInCart
            ? "border-brand-primary/60 hover:border-brand-primary"
            : "border-surface-border hover:border-brand-primary/40"
        }`}
      >
        <div>
          {/* Contenedor Fotográfico con separación superior para no topar el borde de la tarjeta */}
          <div className="relative pt-2.5 sm:pt-3.5 px-2.5 sm:px-3.5">
            {isInCart && hasModifiers && (
              <span
                aria-label={`${totalQuantity} en tu pedido`}
                className="absolute top-2.5 right-2.5 sm:top-3.5 sm:right-3.5 z-10 min-w-6 h-6 px-1.5 rounded-full bg-brand-primary text-white text-[11px] font-black font-mono tabular-nums flex items-center justify-center shadow-sm"
              >
                {totalQuantity}
              </span>
            )}

            <div className="relative w-full aspect-[4/3] bg-surface-card">
              <Image
                src={displayImage}
                alt={product.name}
                fill
                priority={priority}
                loading={priority ? "eager" : undefined}
                sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
                className="object-contain object-center group-hover:scale-105 transition-transform duration-500 ease-out"
              />
            </div>
          </div>

          {/* Información del Producto */}
          <div className="p-3 sm:p-5 pt-2 sm:pt-3 space-y-1 sm:space-y-1.5">
            <h3 className="text-xs sm:text-lg font-black text-text-strong group-hover:text-brand-primary transition-colors uppercase tracking-tight leading-snug font-display line-clamp-2 min-h-[2.2rem] sm:min-h-0">
              {product.name}
            </h3>

            <p className="text-[11px] sm:text-xs text-text-muted line-clamp-1 sm:line-clamp-2 leading-relaxed">
              {product.description}
            </p>
          </div>
        </div>

        {/* Fila Inferior de Precio y Control Inteligente (Stepper inline o Botón Pedir) */}
        <div className="px-3 pb-3 sm:px-5 sm:pb-5 pt-1.5 flex items-center justify-between mt-auto gap-1.5">
          <span className="text-sm sm:text-xl font-black text-text-strong tracking-tight tabular-nums font-mono">
            {formatCurrency(product.basePrice)}
          </span>

          {!hasModifiers && plainQuantity > 0 ? (
            <div
              onClick={(e) => e.stopPropagation()}
              className="inline-flex items-center h-9 sm:h-10 bg-brand-primary text-white rounded-full shadow-xs sm:shadow-sm px-1 gap-0.5 sm:gap-1 shrink-0"
            >
              <button
                type="button"
                onClick={handleDecrement}
                aria-label={
                  plainQuantity === 1
                    ? `Quitar ${product.name} del pedido`
                    : `Disminuir cantidad de ${product.name}`
                }
                className="w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center hover:bg-black/15 transition-colors cursor-pointer active:scale-90"
              >
                {plainQuantity === 1 ? (
                  <Trash2 className="w-3.5 h-3.5 stroke-[2.5]" />
                ) : (
                  <Minus className="w-3.5 h-3.5 stroke-[3]" />
                )}
              </button>

              <span
                data-testid={`product-qty-${product.id}`}
                className="min-w-5 sm:min-w-6 text-center text-xs sm:text-sm font-black font-mono tabular-nums select-none"
              >
                {plainQuantity}
              </span>

              <button
                type="button"
                onClick={handleIncrement}
                disabled={plainQuantity >= MAX_INLINE_QUANTITY}
                aria-label={`Aumentar cantidad de ${product.name}`}
                className="w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center hover:bg-black/15 disabled:opacity-40 transition-colors cursor-pointer active:scale-90"
              >
                <Plus className="w-3.5 h-3.5 stroke-[3]" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={handleDirectAdd}
              aria-label={
                hasModifiers
                  ? `Personalizar y pedir ${product.name}`
                  : `Agregar ${product.name} al pedido`
              }
              className="inline-flex items-center justify-center gap-1 sm:gap-1.5 h-9 sm:h-10 px-3.5 sm:px-4 bg-brand-primary hover:bg-brand-primary-hover text-white text-[11px] sm:text-xs font-black uppercase tracking-wider rounded-full shadow-xs sm:shadow-sm transition-all hover:scale-105 active:scale-95 cursor-pointer shrink-0"
            >
              <Plus className="w-3 h-3 sm:w-3.5 sm:h-3.5 stroke-[3]" />
              <span>{hasModifiers && isInCart ? "Otro" : "Pedir"}</span>
            </button>
          )}
        </div>
      </div>

      {isModalOpen && (
        <ModifierModal
          product={product}
          onClose={() => setIsModalOpen(false)}
        />
      )}
    </>
  );
});
