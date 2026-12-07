"use client";

import React, { useEffect, useRef, useState } from "react";
import { cn } from "@/shared/lib/utils";

export type ScrollRevealDirection = "left" | "right" | "up" | "none";
export type ScrollRevealDistance = "subtle" | "full";

export interface ScrollRevealProps {
  children: React.ReactNode;
  direction?: ScrollRevealDirection;
  distance?: ScrollRevealDistance;
  delayMs?: number;
  threshold?: number;
  once?: boolean;
  className?: string;
}

const HIDDEN_SUBTLE_BY_DIRECTION: Record<ScrollRevealDirection, string> = {
  left: "-translate-x-6 md:-translate-x-14",
  right: "translate-x-6 md:translate-x-14",
  up: "translate-y-6 md:translate-y-10",
  none: "",
};

const HIDDEN_FULL_BY_DIRECTION: Record<ScrollRevealDirection, string> = {
  left: "-translate-x-full",
  right: "translate-x-full",
  up: "translate-y-16",
  none: "",
};

/**
 * Revela contenido con animacion GPU fluida (translate3d + opacity) al entrar en el viewport.
 * Respeta prefers-reduced-motion y degrada de forma segura si IntersectionObserver no existe.
 */
export function ScrollReveal({
  children,
  direction = "up",
  distance = "subtle",
  delayMs = 0,
  threshold = 0.15,
  once = true,
  className,
}: ScrollRevealProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    const node = containerRef.current;
    if (!node) return;

    const prefersReducedMotion =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (prefersReducedMotion || typeof IntersectionObserver === "undefined") {
      const frameId = requestAnimationFrame(() => setIsVisible(true));
      return () => cancelAnimationFrame(frameId);
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setIsVisible(true);
            if (once) {
              observer.unobserve(entry.target);
            }
          } else if (!once) {
            setIsVisible(false);
          }
        }
      },
      {
        threshold,
        rootMargin: "0px 0px -48px 0px",
      }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [threshold, once]);

  const hiddenTransform =
    distance === "full"
      ? HIDDEN_FULL_BY_DIRECTION[direction]
      : HIDDEN_SUBTLE_BY_DIRECTION[direction];

  return (
    <div ref={containerRef} className={cn("overflow-x-clip", className)}>
      <div
        style={delayMs > 0 ? { transitionDelay: `${delayMs}ms` } : undefined}
        data-revealed={isVisible ? "true" : "false"}
        className={cn(
          "will-change-transform transition-[transform,opacity] motion-reduce:transition-none motion-reduce:transform-none",
          distance === "full"
            ? "duration-1000 ease-[cubic-bezier(0.16,1,0.3,1)]"
            : "duration-700 ease-[cubic-bezier(0.22,1,0.36,1)]",
          isVisible
            ? "opacity-100 translate-x-0 translate-y-0"
            : cn("opacity-0", hiddenTransform)
        )}
      >
        {children}
      </div>
    </div>
  );
}
