# 02. Empaquetado Movil Multi-Tenant con Capacitor

## 1. Descripcion General
La aplicacion movil Android se empaqueta a partir del mismo frontend Next.js mediante Capacitor (`@capacitor/core`, `@capacitor/cli`, `@capacitor/android`) y un shell nativo ligero (`frontend/capacitor-shell`) que apunta al dominio configurado por perfil (`CAP_SERVER_URL`). Esto permite generar tanto la aplicacion base de la plataforma (**Mesafy**) como aplicaciones white-label por comercio afiliado (ej. `la-granjita-repartidor`, `la-granjita-cliente`) desde un unico proyecto Android sin duplicar codigo.

## 2. Arquitectura Multi-Tenant y Gestion de Sucursales

* **Un APK por Tenant y Rol (no por sucursal):** Cada perfil en `scripts/mobile/apps/<perfil>.json` representa una aplicacion aislada por `appId` (ej. `com.mesafy.repartidor`, `com.mesafy.lagranjita.repartidor`, `com.mesafy.lagranjita`).
* **Cobertura Multi-Sucursal en Tiempo de Ejecucion:**
  * **App Cliente (`role: "storefront"`):** Apunta a la raiz del dominio del comercio (o `/[slug]`) donde operan todas las sucursales del tenant, la seleccion de sucursal y el enrutamiento por geocercas PostGIS.
  * **App Repartidor (`role: "driver"`):** Apunta a `/repartidor`. El estado operativo (`useDriverStore`) sincroniza la sucursal asignada al perfil (`profile.branchId`) o permite filtrar/consultar multiples sucursales del mismo tenant, suscribiendose dinamicamente a SignalR por `branchId` y `tenantSlug`.
* **Servicios Nativos Agnosticos al Tenant:** El servicio GPS en primer plano (`DriverLocationForegroundService`) y la boveda biometrica (`BiometricVault`) reciben `tenantSlug`, `apiBaseUrl`, `driverId` y `orderId` dinamicamente desde la sesion web.

## 3. Aislamiento de Branding por Build (Overlay de Recursos)

Para evitar que la compilacion de un cliente contamine el arbol base versionado en Git (`frontend/android/app/src/main/res/`) o filtre su logotipo hacia otros perfiles:

1. `scripts/mobile/build-apk.ps1` genera los iconos adaptativos y pantallas de carga (`splash.png`) mediante `scripts/mobile/generate-android-icons.ps1` dentro de un directorio efimero ignorado por Git: `frontend/android/app/build/brand-res/<profileId>/`.
2. `frontend/android/app/build.gradle` recibe la propiedad opcional `-PcapBrandResDir=<ruta>` y la anade a `sourceSets.debug.res.srcDirs` y `sourceSets.release.res.srcDirs`.
3. En la jerarquia de fusion de recursos de Android Gradle Plugin (`buildType > productFlavor > main`), los recursos del perfil sobrescriben los de `src/main/res/` unicamente durante esa compilacion. Si un perfil no define `iconPath`, Gradle utiliza los recursos base limpios de `src/main/res/`.

## 4. Configuracion de Perfiles (`scripts/mobile/apps/`)

Cada archivo JSON en `scripts/mobile/apps/` define los parametros del APK:

| Campo | Descripcion |
| :--- | :--- |
| `id` | Identificador del perfil y prefijo del APK en `dist/mobile/`. |
| `appId` | `applicationId` de Android (unico por aplicacion en Google Play / dispositivo). |
| `appName` | Nombre visible en el lanzador de Android (`manifestPlaceholders.appName`). |
| `tenantSlug` | Identificador del comercio (`null` para la app global de plataforma). |
| `role` | Rol operativo (`driver` o `storefront`). |
| `serverBaseUrl` | Dominio base del comercio o plataforma (opcional; por defecto `https://mesafy.doicela.dev`). |
| `startPath` | Ruta inicial de entrada (`/` o `/repartidor`). |
| `iconPath` | Ruta relativa al repositorio del logotipo fuente PNG para generar el overlay de iconos y splash (opcional). |
| `iconBackgroundColor` | Color hexadecimal de fondo del icono adaptativo y splash screen (por defecto `#FFFFFF`). |
| `versionCode` / `versionName` | Versionado del paquete Android. |

## 5. Flujo de Compilacion de APKs

### 5.1. Prerrequisitos de Entorno
* JDK 21 (ej. Eclipse Temurin 21) en `PATH` o `JAVA_HOME`.
* Android SDK (`ANDROID_HOME` o `%LOCALAPPDATA%\Android\Sdk`) con Build-Tools y Platform 34+.
* Node.js 20+ y pnpm 10+.

### 5.2. Comandos de Compilacion Automatizada

```powershell
# Compilar app base de plataforma (perfil por defecto: mesafy-repartidor)
powershell -ExecutionPolicy Bypass -File scripts/mobile/build-apk.ps1 -BuildType debug

# Compilar app white-label de repartidor para un tenant especifico
powershell -ExecutionPolicy Bypass -File scripts/mobile/build-apk.ps1 -App la-granjita-repartidor -BuildType debug

# Compilar e instalar via USB con tunel inverso local
powershell -ExecutionPolicy Bypass -File scripts/mobile/build-apk.ps1 -App la-granjita-repartidor -BuildType debug -Install -UsbReverse
```

El artefacto final se copia a `dist/mobile/<perfil>-<debug|release>.apk` sin modificar archivos versionados en `frontend/android/app/src/main/res/`.

### 5.3. Permisos Nativos en AndroidManifest.xml
El manifiesto (`frontend/android/app/src/main/AndroidManifest.xml`) declara permisos para red, telemetria GPS en primer y segundo plano (`ACCESS_FINE_LOCATION`, `ACCESS_COARSE_LOCATION`, `ACCESS_BACKGROUND_LOCATION`, `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_LOCATION`), notificaciones (`POST_NOTIFICATIONS`) y `WAKE_LOCK`, ademas de visibilidad de intents para navegacion externa (`geo`, `waze`, `tel`, `https`).

---

## 6. Coexistencia PWA y Empaquetado Hibrido

La plataforma mantiene una arquitectura unificada de cliente:
* **Canal Web PWA:** Si el repartidor o cliente ingresa desde Chrome/Safari en Android/iOS, la aplicacion opera como Progressive Web App con manifiesto dinamico por tenant.
* **Canal Nativo Capacitor:** Si se instala el APK generado, la aplicacion corre en WebView con aceleracion por hardware WebGL (MapLibre GL JS), puente nativo a telemetria GPS en segundo plano y autenticacion biometrica con `AndroidKeyStore`.

---

## Navegacion de Documentacion
* **Anterior:** [01. Infraestructura Local con Docker Compose](./01-infraestructura-docker.md)
* **Siguiente:** [03. Guia Tecnica de CI/CD, Despliegue Automatizado y Rollback](./03-guia-despliegue-devops.md)
* **Indice General:** [README Principal](../../README.md)
