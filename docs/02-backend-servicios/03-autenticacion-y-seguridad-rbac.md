# 03. Autenticacion, Sesiones y Seguridad RBAC

Este documento define la arquitectura integral de seguridad, emision de tokens JWT, gestion de sesiones persistentes mediante rotacion de refresh tokens y control de acceso basado en roles (RBAC) con soporte multitenant en la plataforma.

---

## 1. Arquitectura de Seguridad y Flujo de Sesion

El sistema implementa autenticacion sin estado (*stateless*) mediante tokens de acceso de corta duracion (15 minutos) acompanados de tokens de refresco (*Refresh Tokens*) criptograficamente seguros de larga duracion (7 dias).

### 1.1. Principios de Seguridad Aplicados
* **Cero Parches y Cero Almacenamiento Inseguro:** El `refresh_token` nunca se almacena en `localStorage` ni en `sessionStorage` en el cliente. Se transmite exclusivamente a traves de una cookie `HttpOnly`, `Secure` y `SameSite=Strict` acotada a la ruta `/api/v1/auth`.
* **Hashing Criptografico en Base de Datos:** Los refresh tokens no se guardan en texto plano en la base de datos. Se almacena un resumen criptografico SHA-256 (`TokenHash`) para mitigar el impacto ante una eventual fuga de datos.
* **Rotacion Estricta y Deteccion de Reutilizacion:** Cada llamada a renovacion invalida el token actual y emite uno nuevo. Si un token revocado intenta ser reutilizado, se detecta un posible compromiso de sesion y se revoca inmediatamente toda la familia de tokens asociada al usuario.
* **Aislamiento Multitenant en JWT:** El token de acceso incluye el claim `tenant_id` y `branch_id`. El middleware `TenantResolutionMiddleware` prioriza este claim para resolver el contexto de la peticion sin permitir manipulacion por cabeceras del cliente.

---

## 2. Diagramas de Secuencia Criptografica

### 2.1. Flujo de Autenticacion Inicial (Login)

```mermaid
sequenceDiagram
    autonumber
    actor Cliente as Navegador / Terminal POS
    participant API as AuthEndpoints (POST /login)
    participant Handler as LoginHandler
    participant BCrypt as BCryptPasswordHasher
    participant TokenProv as JwtTokenProvider
    participant DB as PostgreSQL (Users / RefreshTokens)

    Cliente->>API: POST /api/v1/auth/login { email, password }
    API->>Handler: Ejecuta LoginCommand
    Handler->>DB: Busca usuario por email (normalizado)
    DB-->>Handler: Entidad User (con PasswordHash y Tenant)
    Handler->>BCrypt: Verify(password, user.PasswordHash)
    BCrypt-->>Handler: true / false
    alt Credenciales Invalidas o Usuario Inactivo
        Handler-->>API: Result.Failure(AuthErrors.InvalidCredentials)
        API-->>Cliente: 401 Unauthorized / RFC 7807 ProblemDetails
    else Credenciales Validas
        Handler->>TokenProv: GenerateAccessToken(user)
        TokenProv-->>Handler: Access Token JWT (15 min)
        Handler->>TokenProv: GenerateRefreshToken()
        TokenProv-->>Handler: Raw Token (64 bytes CSPRNG) + Hash SHA-256
        Handler->>DB: Guarda RefreshTokenEntity (TokenHash, ExpiresAt)
        DB-->>Handler: Confirmacion de persistencia
        Handler-->>API: Result.Success(LoginResponse)
        API->>Cliente: Set-Cookie: refresh_token=... (HttpOnly, SameSite=Strict)<br/>Body: { accessToken, user, expiresAt }
    end
```

### 2.2. Flujo de Renovacion de Token y Rotacion (Refresh)

```mermaid
sequenceDiagram
    autonumber
    actor Cliente as Navegador / Axios Interceptor
    participant API as AuthEndpoints (POST /refresh)
    participant Handler as RefreshTokenHandler
    participant TokenProv as JwtTokenProvider
    participant DB as PostgreSQL (RefreshTokens / Users)

    Cliente->>API: POST /api/v1/auth/refresh (Cookie: refresh_token=...)
    API->>Handler: Ejecuta RefreshTokenCommand(rawToken)
    Handler->>TokenProv: HashToken(rawToken) -> SHA-256
    Handler->>DB: Busca RefreshTokenEntity por Hash con Include(User)
    DB-->>Handler: RefreshTokenEntity
    alt Token no existe o esta revocado / expirado
        Handler-->>API: Result.Failure(AuthErrors.InvalidRefreshToken)
        API-->>Cliente: 401 Unauthorized
    else Token Activo y Valido
        Handler->>DB: Marca token actual como IsRevoked = true
        Handler->>TokenProv: GenerateAccessToken(user)
        TokenProv-->>Handler: Nuevo Access Token (15 min)
        Handler->>TokenProv: GenerateRefreshToken()
        TokenProv-->>Handler: Nuevo Raw Token + Hash
        Handler->>DB: Inserta nuevo RefreshTokenEntity (vinculado a User)
        DB-->>Handler: Confirmacion de transaccion
        Handler-->>API: Result.Success(RefreshTokenResponse)
        API->>Cliente: Set-Cookie: refresh_token=... (Nuevo token)<br/>Body: { accessToken, user, expiresAt }
    end
```

### 2.3. Flujo de Registro de Cliente con Sesion Inmediata (Register)

```mermaid
sequenceDiagram
    autonumber
    actor Cliente as Navegador Web / Storefront
    participant API as AuthEndpoints (POST /register)
    participant Handler as RegisterHandler
    participant DB as PostgreSQL (Users / Customers / Roles)
    participant BCrypt as BCryptPasswordHasher
    participant TokenProv as JwtTokenProvider

    Cliente->>API: POST /api/v1/auth/register { fullName, email, phone, password, tenantSlug }
    API->>Handler: Ejecuta RegisterCommand
    Handler->>DB: Verifica si email existe en el tenant o global
    alt Correo ya registrado
        Handler-->>API: Result.Failure(AuthErrors.EmailAlreadyRegistered)
        API-->>Cliente: 409 Conflict / RFC 7807 ProblemDetails
    else Correo disponible
        Handler->>BCrypt: Hash(password)
        Handler->>DB: Inserta User con Role: Customer
        Handler->>DB: Inserta o vincula Customer (Directorio SRI)
        Handler->>TokenProv: GenerateAccessToken(user, roles, tenantId)
        TokenProv-->>Handler: Access Token JWT (15 min)
        Handler->>TokenProv: GenerateRefreshToken()
        TokenProv-->>Handler: Raw Token + Hash SHA-256
        Handler->>DB: Inserta RefreshTokenEntity
        DB-->>Handler: Transaccion confirmada
        Handler-->>API: Result.Success(RegisterResponse)
        API->>Cliente: Set-Cookie: refreshToken=... (HttpOnly, SameSite=Lax)<br/>Body: { accessToken, user, expiresAt }
    end
```

### 2.4. Flujo de Autenticacion Federada con Google (OpenID Connect)

```mermaid
sequenceDiagram
    autonumber
    actor Cliente as Navegador Web (Google Sign-In)
    participant API as AuthEndpoints (POST /google)
    participant Handler as GoogleAuthHandler
    participant Validator as GoogleTokenValidator
    participant Google as Servidores Google (tokeninfo)
    participant DB as PostgreSQL (Users / Customers / RefreshTokens)
    participant TokenProv as JwtTokenProvider

    Cliente->>API: POST /api/v1/auth/google { idToken, tenantSlug }
    API->>Handler: Ejecuta GoogleAuthCommand
    Handler->>Validator: ValidateAsync(idToken)
    Validator->>Google: GET oauth2.googleapis.com/tokeninfo?id_token=...
    Google-->>Validator: Payload JSON (sub, email, email_verified, name, aud)
    Validator-->>Handler: Result.Success(GoogleTokenPayload)
    Handler->>DB: Busca User por email verificado (IgnoreQueryFilters)
    alt Usuario no existe (Primer acceso JIT)
        Handler->>DB: Crea User (Rol: Customer, IsEmailVerified: true)
        Handler->>DB: Crea Customer con IdentificationNumber: CF-{userId}
    else Usuario existe
        Handler->>DB: Asegura IsEmailVerified: true
    end
    Handler->>TokenProv: GenerateAccessToken(user, roles, tenantId, branchId)
    TokenProv-->>Handler: Access Token JWT (15 min)
    Handler->>TokenProv: GenerateRefreshToken()
    TokenProv-->>Handler: Raw Token + Hash SHA-256
    Handler->>DB: Guarda RefreshTokenEntity
    Handler-->>API: Result.Success(GoogleAuthResponse)
    API->>Cliente: Set-Cookie: refreshToken=... (HttpOnly, SameSite=Lax)<br/>Body: { accessToken, user, expiresAt }
```

---

## 3. Especificacion del Token JWT (Access Token)

### 3.1. Estructura de Claims

El token de acceso es firmado mediante el algoritmo **HMAC-SHA256 (HS256)** utilizando una clave secreta simetrica configurable de al menos 256 bits inyectada desde la variable de entorno `JWT_SECRET` (o `Jwt__SecretKey` en `.env`). Por politica de repositorio publico seguro, esta clave nunca reside en `appsettings.json`.

| Claim | Estandar / Clave | Descripcion | Ejemplo |
| :--- | :--- | :--- | :--- |
| `sub` | `ClaimTypes.NameIdentifier` | Identificador unico del usuario (UUID) | `"b9a71dc1-1a32-4754-a957-3b2d13aa11e1"` |
| `email` | `ClaimTypes.Email` | Correo electronico del usuario | `"admin@asaderochic.com"` |
| `name` | `ClaimTypes.Name` | Nombre completo o razon social | `"Administrador Sucursal Norte"` |
| `role` | `ClaimTypes.Role` | Rol operativo asignado en el sistema | `"TenantAdmin"` |
| `tenant_id` | Personalizado (`tenant_id`) | UUID del Tenant al que pertenece el usuario | `"00000000-0000-0000-0000-000000000001"` |
| `branch_id` | Personalizado (`branch_id`) | UUID de la sucursal asignada (si aplica) | `"550e8400-e29b-41d4-a716-446655440000"` |
| `jti` | `JwtRegisteredClaimNames.Jti` | Identificador unico del JWT para prevencion de repeticion | UUIDv4 |
| `exp` | `JwtRegisteredClaimNames.Exp` | Marca de tiempo UNIX de expiracion (15 min) | `1730214300` |
| `iss` | `JwtRegisteredClaimNames.Iss` | Emisor configurado (`Jwt:Issuer`) | `"DeliveryPlatform"` |
| `aud` | `JwtRegisteredClaimNames.Aud` | Audiencia configurada (`Jwt:Audience`) | `"DeliveryPlatformClients"` |

### 3.2. Configuracion de la Cookie de Refresh Token

| Atributo | Valor | Proposito de Seguridad |
| :--- | :--- | :--- |
| `HttpOnly` | `true` | Bloquea el acceso a la cookie desde scripts de JavaScript, previniendo robo via XSS. |
| `Secure` | `true` en Produccion | Transmite la cookie unicamente bajo canales cifrados HTTPS. |
| `SameSite` | `SameSiteMode.Strict` | Impide que la cookie sea enviada en peticiones cross-site, neutralizando ataques CSRF. |
| `Path` | `/api/v1/auth` | Restringe el envio automatico de la cookie unicamente a las rutas de autenticacion. |
| `Expires` | `DateTimeOffset.UtcNow.AddDays(7)` | Caducidad sincronizada con la vigencia del registro en base de datos. |

---

## 4. Matriz de Roles y Politicas de Autorizacion (RBAC)

El sistema define siete roles operativos estandarizados en el enum `UserRole`:

| Rol | Alcance de Acceso | Funciones Permitidas |
| :--- | :--- | :--- |
| `SuperAdmin` | Global (Plataforma) | Administracion de todos los tenants, provisionamiento de bases de datos y configuraciones globales. |
| `TenantAdmin` | Tenant (Empresa) | Gestion comercial de la empresa, alta de sucursales, definicion de cartas, precios, recetas y usuarios. |
| `BranchManager` | Sucursal | Supervision de operaciones locales, arqueos de caja, reportes de turno e inventario fisico. |
| `Cashier` | Terminal POS / Sucursal | Apertura y cierre de caja, registro de ventas de mostrador, cobros en efectivo y tarjeta. |
| `KitchenStaff` | KDS / Sucursal | Visualizacion de comandas en tiempo real, cambio de estado de preparacion a listo. |
| `Driver` | Logistica / Despacho | Telemetria GPS, recepcion de asignaciones de pedido, marcacion de salida y entrega al cliente. |
| `Customer` | Storefront Web / PWA | Navegacion del catalogo, realizacion de pedidos, seguimiento satelital de entregas. |

### 4.1. Politicas de Autorizacion en ASP.NET Core

Las politicas estan registradas formalmente en `Program.cs`:

```csharp
builder.Services.AddAuthorization(options =>
{
    options.AddPolicy("SuperAdminOnly", policy =>
        policy.RequireRole(UserRole.SuperAdmin.ToString()));

    options.AddPolicy("TenantAdminOnly", policy =>
        policy.RequireRole(UserRole.SuperAdmin.ToString(), UserRole.TenantAdmin.ToString()));

    options.AddPolicy("BranchStaffOnly", policy =>
        policy.RequireRole(
            UserRole.SuperAdmin.ToString(),
            UserRole.TenantAdmin.ToString(),
            UserRole.BranchManager.ToString(),
            UserRole.Cashier.ToString(),
            UserRole.KitchenStaff.ToString()));

    options.AddPolicy("KitchenOnly", policy =>
        policy.RequireRole(
            UserRole.SuperAdmin.ToString(),
            UserRole.TenantAdmin.ToString(),
            UserRole.BranchManager.ToString(),
            UserRole.KitchenStaff.ToString()));

    options.AddPolicy("CashierOnly", policy =>
        policy.RequireRole(
            UserRole.SuperAdmin.ToString(),
            UserRole.TenantAdmin.ToString(),
            UserRole.BranchManager.ToString(),
            UserRole.Cashier.ToString()));

    options.AddPolicy("DriverOnly", policy =>
        policy.RequireRole(
            UserRole.SuperAdmin.ToString(),
            UserRole.Driver.ToString()));
});
```

---

## 5. Implementacion de Vertical Slices (`Delivery.Features/Auth`)

La funcionalidad de seguridad se encuentra dividida en 6 rebanadas verticales independientes y cohesivas:

### 5.1. Catalogo de Slices

1. **Login:** `Delivery.Features.Auth.Login`
   - Endpoint: `POST /api/v1/auth/login`
   - Validacion de credenciales con BCrypt, emision de JWT y establecimiento de cookie de refresh token.
2. **Register:** `Delivery.Features.Auth.Register`
   - Endpoint: `POST /api/v1/auth/register`
   - Registro de comensales con rol `Customer`, alta en directorio SRI del tenant y emision de sesion inmediata.
3. **GoogleAuth:** `Delivery.Features.Auth.GoogleAuth`
   - Endpoint: `POST /api/v1/auth/google`
   - Verificacion criptografica de Google ID Token (OpenID Connect) con soporte FedCM, aprovisionamiento Just-In-Time de cuenta comensal con correo verificado (`IsEmailVerified = true`), resolucion determinista de directorio fiscal y emision de sesion JWT.
   - **Manejo de Unicidad Fiscal:** A los clientes autenticados via Google se les asigna `IdentificationNumber = $"CF-{user.Id:N}"[..18]` de tipo `CONSUMIDOR_FINAL`. Esto evita colisiones con el indice unico `IX_Customers_TenantId_IdentificationNumber` de PostgreSQL cuando multiples clientes operan en el mismo tenant sin haber ingresado cedula/RUC todavia.
   - **Integracion Frontend:** SDK Google Identity Services (GIS) configurado con `renderButton` para soporte universal de popups y modo incognito, complementado con fallback accesible y desacoplado en `GoogleDevAuthModal.tsx`.
4. **RefreshToken:** `Delivery.Features.Auth.RefreshToken`
   - Endpoint: `POST /api/v1/auth/refresh`
   - Extraccion del token desde cookie o cabecera, rotacion atomica y emision de nuevo par de credenciales.
5. **GetCurrentUser:** `Delivery.Features.Auth.GetCurrentUser`
   - Endpoint: `GET /api/v1/auth/me`
   - Protegido por autenticacion JWT Bearer. Retorna el perfil y los claims del usuario activo.
6. **RevokeToken (Logout):** `Delivery.Features.Auth.RevokeToken`
   - Endpoint: `POST /api/v1/auth/logout`
   - Invalida el refresh token en base de datos y expira inmediatamente la cookie `HttpOnly`.

### 5.1. Registro de Diagnóstico y Causas Raíz Resueltas (Google OAuth)

| Incidente / Síntoma | Causa Raíz Identificada | Solución Arquitectónica Aplicada |
| :--- | :--- | :--- |
| **`Client ID is not found (403)`** | Se había copiado por error el `Client Secret` (`GOCSPX-...`) en lugar del `Client ID` (`...apps.googleusercontent.com`) en las variables de entorno. | Centralización canónica de variables en `.env` en la raíz con el `Client ID` correcto `747427996536-srqjcuroq0m7r9knu7dotqlefc7qp1oc.apps.googleusercontent.com`. |
| **`The given origin is not allowed for the given client ID`** | Google Cloud Console no tenía autorizado `http://localhost:3005` y los cambios no se habían persistido en la consola (botón "Guardar" pendiente). Adicionalmente, la red CDN de Google requiere un tiempo de propagación de 5 a 15 minutos. | Registro explícito de los orígenes JavaScript (`http://localhost:3005`, `http://localhost`, `http://127.0.0.1:3005`, dominios de producción) y persistencia consolidada en Google Cloud. |
| **Google One Tap bloqueado / Sin popup al hacer clic** | Se invocaba `window.google.accounts.id.prompt()` en el `onClick` de un botón HTML personalizado. La API `prompt()` corresponde exclusivamente al banner flotante superior (One Tap), el cual se suprime automáticamente si no hay cookies de sesión activas (ej. modo incógnito) o tras cierres previos. | Implementación del método oficial `google.accounts.id.renderButton()`. Google monta su iframe con botón píldora que abre directamente la ventana emergente nativa de selección de cuentas. |
| **Error de Hidratación React (`<form> cannot be descendant of <form>`)** | El modal de pruebas de Google Auth contenía una etiqueta `<form>` y estaba incrustado dentro del `<form>` de `LoginForm`. | Sustitución del `<form>` interno del modal por contenedores `<div>` accesibles con control de tecla `Enter` y extracción modular a `GoogleDevAuthModal.tsx`. |
| **`DbUpdateException: 23505 duplicate key value violates unique constraint "IX_Customers_TenantId_IdentificationNumber"`** | En la creación Just-In-Time de clientes dentro de `GoogleAuthHandler`, se asignaba estáticamente `IdentificationNumber = "9999999999999"` (Consumidor Final). Al existir un índice único sobre `(TenantId, IdentificationNumber)`, cualquier segundo usuario que iniciara sesión con Google en el mismo restaurante colisionaba en PostgreSQL arrojando error 500. | Generación determinista y única de identificación para clientes sin cédula fiscal: `IdentificationNumber = $"CF-{user.Id:N}"[..18]`. Garantiza unicidad absoluta por cliente y tenant. |
| **Advertencia FedCM en consola del navegador** | Google Identity Services deprecó los flujos tradicionales de cookies de terceros y requiere la especificación Federated Credential Management. | Activación explícita de `use_fedcm_for_prompt: true` en la inicialización del SDK de Google. |

---

## 6. Pruebas Unitarias y de Integracion Arquitectonica

La suite de pruebas en `AuthHandlerTests.cs` y las pruebas de arquitectura en `VerticalSliceArchitectureBoundaryTests.cs` garantizan:

* Autenticacion correcta con hash de contrasena valido y bloqueo ante contrasenas erroneas.
* Bloqueo de inicio de sesion para usuarios inactivos (`IsActive = false`) o tenants inactivos.
* Rotacion criptografica exitosa del refresh token con invalidacion del token precedente.
* Cero dependencias cruzadas entre las rebanadas de `Delivery.Features.Auth.*`.
* Cumplimiento estricto de convenciones de nombres de VSA (sin sufijos prohibidos `Service`, `Repository` o `Manager` en la capa de caracteristicas).

---

## 7. Politica Perimetral de CORS y Origenes Permitidos

Para mitigar riesgos de CSRF y fuga de tokens de sesion con credenciales (`AllowCredentials()`), el backend implementa una politica de validacion dinamica de origenes en `Program.cs` vinculada a la variable `PLATFORM_DOMAIN` (o `NEXT_PUBLIC_PLATFORM_DOMAIN`):

```csharp
policy.SetIsOriginAllowed(origin =>
{
    if (string.IsNullOrWhiteSpace(origin)) return false;
    if (!Uri.TryCreate(origin, UriKind.Absolute, out var uri)) return false;
    var host = uri.Host;

    // 1. Origenes locales de desarrollo
    if (host.Equals("localhost", StringComparison.OrdinalIgnoreCase) ||
        host.Equals("127.0.0.1", StringComparison.OrdinalIgnoreCase))
        return true;

    // 2. Origenes explícitamente configurados en Cors:AllowedOrigins
    if (allowedOrigins.Any(ao => string.Equals(ao, origin, StringComparison.OrdinalIgnoreCase)))
        return true;

    // 3. Dominio raiz de produccion y subdominios dinamicos de tenants (*.mesafy.doicela.dev)
    if (host.Equals(platformDomain, StringComparison.OrdinalIgnoreCase) ||
        host.EndsWith("." + platformDomain, StringComparison.OrdinalIgnoreCase))
        return true;

    return false;
})
.AllowAnyHeader()
.AllowAnyMethod()
.AllowCredentials();
```

---

## 8. Autenticación Biométrica y Passkeys (FIDO2 / WebAuthn)

La plataforma incorpora soporte nativo para autenticación sin contraseña (*passwordless*) y segundo factor resistente a phishing mediante el estándar W3C WebAuthn / FIDO2 (Passkeys). Permite a los usuarios y operadores autenticarse con Face ID, Touch ID, Windows Hello o llaves de hardware (YubiKey).

### 8.1. Arquitectura de Aislamiento Multi-Tenant (RP ID y Orígenes)

Dado que la plataforma soporta dominio raíz, subdominios por comercio (`tenant.mesafy.doicela.dev`) y dominios personalizados (`CustomDomain`), la resolución de la entidad Relying Party (RP ID) es dinámica:

| Contexto de Red | Origen Detectado | RP ID Resuelto | Alcance de la Credencial |
| :--- | :--- | :--- | :--- |
| **Desarrollo Local** | `http://localhost:3005` | `localhost` | Aislado a desarrollo local |
| **Subdominio de Plataforma** | `https://la-granjita.mesafy.doicela.dev` | `mesafy.doicela.dev` | Compartida entre todos los subdominios de la plataforma |
| **Dominio Personalizado** | `https://pedidos.lagranjita.com` | `pedidos.lagranjita.com` | Estricta al dominio propio del establecimiento |

### 8.2. Almacenamiento y Ciclo de Vida de Desafíos (Challenges)

* **Consumo Atómico de Desafíos:** Los desafíos criptográficos generados se persisten temporalmente en Redis bajo la clave `webauthn:reg:{userId}` o `webauthn:login:{sessionId}` con TTL de 5 minutos.
* **Prevención de Replay:** La extracción se ejecuta mediante `StringGetDeleteAsync`, asegurando que cada desafío sea estrictamente monouso y destruido inmediatamente tras su primera lectura.
* **Protección contra Autenticadores Clonados:** Cada aserción valida que el contador de firmas entrante (`SignCount`) sea estrictamente superior al último registrado en la entidad `WebAuthnCredential`. Discrepancias provocan el rechazo inmediato por alerta de clonación.

### 8.3. Diagrama de Secuencia WebAuthn (Login)

```mermaid
sequenceDiagram
    autonumber
    actor Usuario as Navegador / Dispositivo
    participant Frontend as usePasskeyAuth / @simplewebauthn
    participant API as WebAuthnEndpoints (POST /login/complete)
    participant Provider as Fido2WebAuthnProvider
    participant Redis as Redis (ChallengeStore)
    participant DB as PostgreSQL (WebAuthnCredentials)

    Usuario->>Frontend: Clic en "Iniciar con Llave de Acceso"
    Frontend->>API: POST /api/v1/auth/webauthn/login/options { email, tenantSlug }
    API->>Provider: GenerateLoginOptionsAsync()
    Provider->>Redis: Almacena AssertionOptions (TTL 5 min)
    API-->>Frontend: { options, sessionId }
    Frontend->>Usuario: startAuthentication(options) -> Diálogo biométrico del SO
    Usuario-->>Frontend: Aserción firmada por hardware seguro
    Frontend->>API: POST /api/v1/auth/webauthn/login/complete { sessionId, assertion, tenantSlug }
    API->>Redis: RetrieveAndRemoveChallengeAsync(sessionId) (atómico)
    API->>DB: Busca WebAuthnCredential por CredentialId (RawId)
    API->>Provider: VerifyLoginAsync(assertion, storedPublicKey, signCount)
    Provider-->>API: VerifyAssertionResult (SignCount actualizado)
    API->>DB: Actualiza SignCount y LastUsedAt
    API->>API: Emite JWT Access Token (15 min) y Refresh Token (7 días)
    API-->>Frontend: Set-Cookie: refreshToken<br/>Body: { accessToken, user, expiresAt }
```

### 8.4. Catálogo de Endpoints WebAuthn

| Método | Ruta | Autorización | Propósito |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/v1/auth/webauthn/register/options` | `Bearer Token` | Genera desafío y parámetros de creación de credencial |
| `POST` | `/api/v1/auth/webauthn/register/complete` | `Bearer Token` | Valida atestación del authenticator y persiste la Passkey |
| `POST` | `/api/v1/auth/webauthn/login/options` | Público | Genera desafío de autenticación para login biométrico |
| `POST` | `/api/v1/auth/webauthn/login/complete` | Público | Verifica firma de hardware y emite sesión JWT |
| `GET` | `/api/v1/auth/webauthn/credentials` | `Bearer Token` | Lista las llaves registradas del usuario autenticado |
| `PATCH` | `/api/v1/auth/webauthn/credentials/{id}` | `Bearer Token` | Actualiza el nombre amigable de una llave de acceso |
| `DELETE` | `/api/v1/auth/webauthn/credentials/{id}` | `Bearer Token` | Revoca y elimina permanentemente una llave de acceso |

### 8.5. Activación Biométrica Post-Login y Feature Flags de Autenticación
* **Modal Biométrico Post-Login ([`BiometricEnrollmentModal.tsx`](../../frontend/src/features/auth/components/BiometricEnrollmentModal.tsx)):** Montado globalmente en [`providers.tsx`](../../frontend/src/app/providers.tsx). Se dispara únicamente tras un inicio de sesión o registro no biométrico (`pendingBiometricPrompt` en `useAuthStore`, no persistido en `localStorage`). Antes de abrirse, verifica soporte WebAuthn con autenticador de plataforma (`isUserVerifyingPlatformAuthenticatorAvailable`), respeto al opt-out por usuario/dispositivo y ausencia de credenciales previas (`GET /api/v1/auth/webauthn/credentials`). Al activarse, muestra confirmación breve y se cierra automáticamente en 1.8 s.
* **Control de Autenticación por WhatsApp (`NEXT_PUBLIC_ENABLE_WHATSAPP_AUTH`):** Bandera de compilación en [`authFeatures.ts`](../../frontend/src/features/auth/lib/authFeatures.ts) (valor por defecto `false`) que oculta los botones de inicio/registro por WhatsApp mientras el número de Meta Cloud API se encuentre en aprobación.
* **Resiliencia ante Reinicios en `checkAuth()`:** [`useAuthStore.ts`](../../frontend/src/features/auth/store/useAuthStore.ts) limpia la sesión local únicamente ante rechazos explícitos de autenticación (`401`/`403`) y conserva el estado ante fallos transitorios de red.

---

## Navegacion de Documentacion
* **Anterior:** [02. SignalR Hubs](./02-signalr-hubs.md)
* **Siguiente:** [04. Motor Multitenant y Personalizacion](./04-multitenancy-y-personalizacion.md)
* **Indice General:** [README Principal](../../README.md)

