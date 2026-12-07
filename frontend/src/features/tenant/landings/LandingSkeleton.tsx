"use client";

import React from "react";

export function LandingSkeleton() {
  return (
    <div
      className="w-full pb-10 space-y-8 animate-pulse"
      aria-busy="true"
      aria-label="Cargando tienda"
    >
      <div className="w-full h-[320px] sm:h-[420px] bg-surface-muted" />
      <div className="max-w-[1240px] mx-auto px-4 sm:px-8 space-y-6">
        <div className="h-12 w-full max-w-md rounded-full bg-surface-muted mx-auto" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div
              key={idx}
              className="h-64 rounded-2xl bg-surface-muted"
            />
          ))}
        </div>
      </div>
    </div>
  );
}
