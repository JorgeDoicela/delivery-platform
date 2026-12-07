# 01. Infraestructura Docker Compose y Orquestación Unificada

## 1. Descripción General
La persistencia, el motor de caché, la API backend, el frontend web y el proxy perimetral Nginx están orquestados bajo un **único archivo canónico: `docker-compose.yml`** en la raíz del repositorio. Este manifiesto gobierna tanto el entorno de desarrollo local como el despliegue automatizado en servidores de producción.

Toda la parametrización de puertos, contraseñas y claves criptográficas se alimenta exclusivamente del archivo `.env` en la raíz (Única Fuente de la Verdad).

---

## 2. Definición Canónica de Servicios

```mermaid
flowchart TD
    ENV[".env (ÚNICA FUENTE DE LA VERDAD)"] --> COMPOSE["docker-compose.yml (MANIFIESTO ÚNICO)"]
    
    COMPOSE --> POSTGRES["delivery-postgres<br/>PostGIS 19-3.7 (Puerto 5432)"]
    COMPOSE --> REDIS["delivery-redis<br/>Redis 8-alpine (Puerto 6379)"]
    COMPOSE --> BACKEND["delivery-backend<br/>.NET 8 Web API (Puerto 5005)"]
    COMPOSE --> FRONTEND["delivery-frontend<br/>Next.js 16 (Puerto 3005)"]
    COMPOSE --> NGINX["delivery-nginx<br/>Reverse Proxy TLS (Puertos 80/443)"]
    COMPOSE -. "profile: osrm" .-> OSRM["delivery-osrm<br/>OSRM Backend Ecuador (Puerto 5000 interno)"]
```

### 2.1. Base de Datos Principal: `delivery-postgres`
* **Imagen:** `postgis/postgis:19-3.7`
* **Contenedor:** `delivery-postgres`
* **Enlace y Puerto:** `${POSTGRES_BIND_IP:-127.0.0.1}:${POSTGRES_PORT:-5432}:5432` (aislado a localhost en producción).
* **Variables de Entorno:**
  - `POSTGRES_DB=${POSTGRES_DB:-delivery}`
  - `POSTGRES_USER=${POSTGRES_USER:-postgres}`
  - `POSTGRES_PASSWORD=${POSTGRES_PASSWORD:?Definir POSTGRES_PASSWORD en .env}`
* **Volumen Persistente:** `delivery_postgres_data:/var/lib/postgresql` (el directorio `PGDATA` en PostgreSQL 18+ apunta a `/var/lib/postgresql/19/docker`).
* **Script de Inicialización:** `scripts/db/init-postgis.sql` montado en `/docker-entrypoint-initdb.d/01-init-postgis.sql:ro` (extensiones `postgis` y `uuid-ossp`).
* **Healthcheck:**
  ```yaml
  test: ["CMD-SHELL", "pg_isready -U ${POSTGRES_USER:-postgres} -d ${POSTGRES_DB:-delivery}"]
  interval: 5s
  timeout: 5s
  retries: 5
  start_period: 10s
  ```

### 2.2. Motor de Caché y GEO: `delivery-redis`
* **Imagen:** `redis:8-alpine`
* **Contenedor:** `delivery-redis`
* **Enlace y Puerto:** `${REDIS_BIND_IP:-127.0.0.1}:${REDIS_PORT:-6379}:6379` (aislado a localhost en producción).
* **Comando de Arranque:** `redis-server --requirepass ${REDIS_PASSWORD:?Definir REDIS_PASSWORD en .env} --appendonly yes`
* **Volumen Persistente:** `delivery_redis_data:/data`
* **Healthcheck:**
  ```yaml
  test: ["CMD", "redis-cli", "-a", "${REDIS_PASSWORD}", "ping"]
  interval: 5s
  timeout: 5s
  retries: 5
  start_period: 5s
  ```

### 2.3. Backend API .NET 8: `delivery-backend`
* **Imagen:** `${BACKEND_IMAGE:-${IMAGE_REGISTRY_PREFIX:-ghcr.io/jorgedoicela/delivery-platform}/delivery-backend:latest}`
* **Contenedor:** `delivery-backend`
* **Puerto:** `${API_BIND_IP:-127.0.0.1}:${API_PORT:-5005}:5005`
* **Variables de Entorno:**
  - `ASPNETCORE_ENVIRONMENT=${ASPNETCORE_ENVIRONMENT:-Production}`
  - `ASPNETCORE_URLS=http://+:5005`
  - `RESET_DATABASE_ON_STARTUP=${RESET_DATABASE_ON_STARTUP:-false}`
  - `ConnectionStrings__DefaultConnection=Host=postgres;Port=5432;Database=${POSTGRES_DB:-delivery};Username=${POSTGRES_USER:-postgres};Password=${POSTGRES_PASSWORD:?Definir POSTGRES_PASSWORD en .env}`
  - `ConnectionStrings__Redis=redis:6379,password=${REDIS_PASSWORD:?Definir REDIS_PASSWORD en .env}`
  - `Jwt__SecretKey=${JWT_SECRET:?Definir JWT_SECRET en .env}`
  - `INITIAL_ADMIN_PASSWORD=${INITIAL_ADMIN_PASSWORD:?Definir INITIAL_ADMIN_PASSWORD en .env}`
  - `GOOGLE_CLIENT_ID=${GOOGLE_CLIENT_ID:-}`
  - `WHATSAPP_*`, `DEEPSEEK_API_KEY`, `GEMINI_API_KEY`
  - `SMTP_HOST=${SMTP_HOST:-smtp.resend.com}`
  - `SMTP_PORT=${SMTP_PORT:-587}`
  - `SMTP_USER=${SMTP_USER:-resend}`
  - `SMTP_PASSWORD=${SMTP_PASSWORD:-}`
  - `SMTP_SECURE=${SMTP_SECURE:-true}`
  - `SMTP_FROM_EMAIL=${SMTP_FROM_EMAIL:-no-reply@mesafy.doicela.dev}`
  - `SMTP_FROM_NAME=${SMTP_FROM_NAME:-Mesafy Gastronomía}`
  - `ROUTING_OSRM_BASE_URL=${ROUTING_OSRM_BASE_URL:-https://router.project-osrm.org}`
* **Volumen Persistente:** `delivery_uploads_data:/app/uploads` (propiedad de `$APP_UID` en `backend/Dockerfile` para almacenamiento multi-tenant de avatares WebP en `/app/uploads/avatars/{tenantId}/` y códigos QR de pago PNG sin pérdida en `/app/uploads/payment-qrs/{tenantId}/`).
* **Dependencias:** `postgres` y `redis` en estado saludable (`service_healthy`).
* **Healthcheck:**
  ```yaml
  test: ["CMD", "curl", "-f", "http://127.0.0.1:5005/health"]
  interval: 10s
  timeout: 5s
  retries: 5
  start_period: 20s
  ```

### 2.4. Frontend Web Next.js 16: `delivery-frontend`
* **Imagen:** `${FRONTEND_IMAGE:-${IMAGE_REGISTRY_PREFIX:-ghcr.io/jorgedoicela/delivery-platform}/delivery-frontend:latest}`
* **Contenedor:** `delivery-frontend`
* **Puerto:** `${FRONTEND_BIND_IP:-127.0.0.1}:${PORT:-3005}:3005`
* **Variables de Entorno:**
  - `NODE_ENV=production`
  - `PORT=3005`
  - `HOSTNAME=0.0.0.0`
  - `INTERNAL_API_URL=${INTERNAL_API_URL:-http://backend:5005}`
  - `NEXT_PUBLIC_API_URL=${NEXT_PUBLIC_API_URL:-}`
  - `NEXT_PUBLIC_WS_URL=${NEXT_PUBLIC_WS_URL:-}`
  - `NEXT_PUBLIC_PLATFORM_DOMAIN=${NEXT_PUBLIC_PLATFORM_DOMAIN:-mesafy.doicela.dev}`
  - `NEXT_PUBLIC_GOOGLE_CLIENT_ID=${NEXT_PUBLIC_GOOGLE_CLIENT_ID:-}`
  - `NEXT_PUBLIC_ENABLE_WHATSAPP_AUTH=${NEXT_PUBLIC_ENABLE_WHATSAPP_AUTH:-false}`
* **Dependencias:** `backend` en estado saludable (`service_healthy`).
* **Healthcheck:**
  ```yaml
  test: ["CMD", "curl", "-f", "http://127.0.0.1:3005/api/health"]
  interval: 10s
  timeout: 3s
  retries: 3
  start_period: 20s
  ```

### 2.5. Proxy Perimetral TLS: `delivery-nginx`
* **Imagen:** `${NGINX_IMAGE:-${IMAGE_REGISTRY_PREFIX:-ghcr.io/jorgedoicela/delivery-platform}/delivery-nginx:latest}`
* **Contenedor:** `delivery-nginx`
* **Puertos Expuestos:** `80:80` (HTTP) y `443:443` (HTTPS).
* **Volúmenes:** `./docker/nginx/certs:/etc/nginx/certs`
* **Variables de Entorno:**
  - `PLATFORM_DOMAIN=${PLATFORM_DOMAIN:-${NEXT_PUBLIC_PLATFORM_DOMAIN:-mesafy.doicela.dev}}`
* **Dependencias:** `frontend` y `backend` en estado saludable (`service_healthy`).
* **Healthcheck:**
  ```yaml
  test: ["CMD", "curl", "-f", "http://127.0.0.1/health"]
  interval: 10s
  timeout: 3s
  retries: 3
  start_period: 10s
  ```

### 2.6. Motor de Enrutamiento Vial Auto-Hospedado (Opcional): `delivery-osrm`
* **Imagen:** `ghcr.io/project-osrm/osrm-backend:v5.27.1`
* **Contenedor:** `delivery-osrm`
* **Perfil Docker Compose:** `profiles: ["osrm"]` (no interfiere con el arranque estándar si no se ha preparado el mapa).
* **Comando de Arranque:** `osrm-routed --algorithm mld /data/ecuador-latest.osrm`
* **Volumen de Solo Lectura:** `./docker/osrm-data:/data:ro`
* **Preparación Inicial en VPS:** Ejecutar [`scripts/deploy/prepare-osrm-ecuador.sh`](../../scripts/deploy/prepare-osrm-ecuador.sh) para descargar `ecuador-latest.osm.pbf` de Geofabrik y compilar el grafo MLD (`osrm-extract`, `osrm-partition`, `osrm-customize`), fijar `ROUTING_OSRM_BASE_URL=http://osrm:5000` en `.env` y levantar con `docker compose --profile osrm up -d`.

---

## 3. Flujo de Desarrollo y Ciclo de Vida

Para garantizar máxima velocidad de desarrollo sin conflictos de puertos en el host:

1. **Modo Híbrido con Auto-Recarga en Host (Recomendado):**  
   Inicia la persistencia en Docker y ejecuta la API y el Frontend directamente en tu sistema operativo:
   * `pnpm infra:up`: Inicia exclusivamente `postgres` y `redis` (`docker compose up -d postgres redis`).
   * `pnpm dev:backend:watch`: Inicia la API con `dotnet watch` y recarga en caliente (~200ms).
   * `pnpm dev:frontend`: Inicia Next.js con Fast Refresh en el puerto `3005`.

2. **Modo 100% Contenedorizado:**  
   Inicia el stack completo de 5 servicios mediante `pnpm docker:all` (`docker compose up -d`).

---

## 4. Comandos Estandarizados en `package.json`

| Comando | Acción Técnica |
| :--- | :--- |
| `pnpm infra:up` | Levanta únicamente `postgres` y `redis` (`docker compose up -d postgres redis`). |
| `pnpm infra:down` | Detiene y remueve los contenedores de infraestructura (`docker compose down`). |
| `pnpm infra:status` | Consulta el estado y salud activa de los contenedores (`docker compose ps`). |
| `pnpm dev:backend` | Inicia la API de .NET 8 localmente en el puerto `5005`. |
| `pnpm dev:backend:watch` | Inicia la API con recarga en caliente continua (`dotnet watch`). |
| `pnpm dev:frontend` | Inicia el frontend de Next.js en el puerto `3005`. |
| `pnpm docker:all` | Compila y levanta todo el stack en Docker (`docker compose up -d`). |

---

## 5. Scripts de Operación y Despliegue en Producción
Para la gestión del ciclo de vida en servidores remotos y contingencias de producción, los scripts operativos residen en `scripts/deploy/`:
* `scripts/deploy/deploy.sh`: Automatización de despliegue con verificación activa de health checks, preservación de snapshots `:previous` y limpieza automática `prune`.
* `scripts/deploy/rollback.sh`: Reversión inmediata a imágenes Docker con etiqueta `:previous`.

Consulte la guía detallada de CI/CD y despliegue continuo en [03-guia-despliegue-devops.md](./03-guia-despliegue-devops.md).

---

## Navegación de Documentación
* **Anterior:** [03. Herramienta Móvil del Repartidor y Telemetría GPS](../04-frontend-web/03-pantalla-repartidor-gps.md)
* **Siguiente:** [02. Empaquetado Móvil con Capacitor](./02-empaquetado-capacitor.md)
* **Índice General:** [README Principal](../../README.md)
