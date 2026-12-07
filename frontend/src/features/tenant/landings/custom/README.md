# Landings Personalizadas por Comercio y Sucursal

Este directorio aloja landings 100% a medida en React/Next.js para establecimientos o sucursales que requieran una experiencia visual exclusiva más allá de las plantillas configurables en `/admin/personalizacion`.

## Convención de Estructura

```text
custom/
└── <tenant-slug>/
    ├── <TenantName>Landing.tsx          # Landing principal del comercio (default export)
    ├── sections/                        # Subcomponentes modulares (< 400 líneas c/u)
    └── branches/
        └── <BranchName>Landing.tsx      # Override exclusivo para una sucursal (default export)
```

## Contrato de Componente

Todo componente de landing recibe `TenantLandingProps`:

```tsx
"use client";

import type { TenantLandingProps } from "@/features/tenant/landings";

export default function MiRestauranteLanding({ tenant, activeBranch }: TenantLandingProps) {
  return <main>{tenant?.name} - {activeBranch?.name}</main>;
}
```

## Registro en `registry.ts`

1. Para un comercio completo (`CUSTOM_TENANT_LANDINGS`):
   ```ts
   "la-granjita": createLazyLanding(() => import("./custom/la-granjita/LaGranjitaLanding")),
   ```
2. Para una sucursal específica (`CUSTOM_BRANCH_LANDINGS`, por nombre normalizado o por ID numérico):
   ```ts
   "la-granjita:guamani": createLazyLanding(() => import("./custom/la-granjita/branches/GuamaniBranchLanding")),
   ```

La carga diferida (`createLazyLanding` / `next/dynamic`) garantiza que el código de cada comercio se divida automáticamente en su propio chunk y nunca afecte el rendimiento de otros tenants.
