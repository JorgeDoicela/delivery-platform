import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import { authApi } from "../api/authApi";
import { isJwtExpired } from "@/shared/lib/jwt";
import {
  ApiClientError,
  setApiClientAccessToken,
  setApiClientTenantSlug,
  registerApiClientTokenRefresh,
  isPlatformHost,
} from "@/shared/lib/api-client";
import type {
  AuthState,
  AuthUser,
  AuthStatus,
  RegisterRequest,
  GoogleAuthRequest,
  ForgotPasswordRequest,
  ResetPasswordRequest,
  VerifyEmailRequest,
  VerifyEmailResponse,
  ResendVerificationRequest,
  ResendVerificationResponse,
  RequestWhatsAppOtpRequest,
  RequestWhatsAppOtpResponse,
  VerifyWhatsAppOtpRequest,
  CreateWhatsAppChallengeRequest,
  CreateWhatsAppChallengeResponse,
  PollWhatsAppChallengeResponse,
  ExchangeWhatsAppMagicLinkRequest,
  ExchangeWhatsAppMagicLinkResponse,
} from "../types";
import type { LoginFormData } from "../schemas/loginSchema";

const SESSION_STORAGE_KEY = "delivery_has_session";
let inFlightCheckAuthPromise: Promise<boolean> | null = null;

function normalizeAuthUser(user: AuthUser): AuthUser {
  const primaryRole = user.role || user.roles?.[0] || "Customer";
  const isSuperAdmin =
    primaryRole === "SuperAdmin" ||
    Number(primaryRole) === 1 ||
    user.roles?.includes("SuperAdmin");

  if (user.tenantSlug && typeof window !== "undefined") {
    const isPlatform = isPlatformHost(window.location.hostname);
    const isOperationalPath =
      /^\/([a-z0-9_-]+\/)?(cocina|kitchen|mostrador|despacho|admin|repartidor|active-delivery)(\/|$)/i.test(
        window.location.pathname
      );

    // Solo persistir active_tenant_slug si el usuario está en un dominio propio del tenant (!isPlatform)
    // o en una ruta operativa de cocina/admin/repartidor.
    // En la plataforma global (mesafy.doicela.dev), NUNCA fijar el tenant en localStorage para no secuestrar la plataforma multimarca.
    if (!isPlatform || (isOperationalPath && !isSuperAdmin)) {
      setApiClientTenantSlug(user.tenantSlug);
    }
  }
  return {
    ...user,
    role: primaryRole,
    isActive: user.isActive ?? true,
  };
}

function buildAuthenticatedSessionState(accessToken: string, user: AuthUser) {
  const normalizedUser = normalizeAuthUser(user);
  setApiClientAccessToken(accessToken);
  if (typeof window !== "undefined") {
    localStorage.setItem(SESSION_STORAGE_KEY, "1");
  }
  return {
    user: normalizedUser,
    accessToken,
    isAuthenticated: true,
    status: "success" as AuthStatus,
    error: null,
    pendingBiometricPrompt: true,
  };
}

function buildFailedAuthState(message: string) {
  setApiClientAccessToken(null);
  if (typeof window !== "undefined") {
    localStorage.removeItem(SESSION_STORAGE_KEY);
  }
  return {
    user: null,
    accessToken: null,
    isAuthenticated: false,
    status: "error" as AuthStatus,
    error: message,
    pendingBiometricPrompt: false,
  };
}

interface AuthActions {
  login: (credentials: LoginFormData) => Promise<boolean>;
  register: (data: RegisterRequest) => Promise<boolean>;
  loginWithGoogle: (data: GoogleAuthRequest) => Promise<boolean>;
  forgotPassword: (data: ForgotPasswordRequest) => Promise<{ success: boolean; message: string }>;
  resetPassword: (data: ResetPasswordRequest) => Promise<{ success: boolean; message: string }>;
  verifyEmail: (data: VerifyEmailRequest) => Promise<VerifyEmailResponse>;
  resendVerification: (data: ResendVerificationRequest) => Promise<ResendVerificationResponse>;
  requestWhatsAppOtp: (data: RequestWhatsAppOtpRequest) => Promise<RequestWhatsAppOtpResponse>;
  verifyWhatsAppOtp: (data: VerifyWhatsAppOtpRequest) => Promise<boolean>;
  createWhatsAppChallenge: (data?: CreateWhatsAppChallengeRequest) => Promise<CreateWhatsAppChallengeResponse>;
  pollWhatsAppChallenge: (challengeId: string, tenantSlug?: string) => Promise<PollWhatsAppChallengeResponse>;
  exchangeWhatsAppMagicLink: (data: ExchangeWhatsAppMagicLinkRequest) => Promise<ExchangeWhatsAppMagicLinkResponse | null>;
  logout: () => Promise<void>;
  checkAuth: (forceRefresh?: boolean) => Promise<boolean>;
  setAccessToken: (token: string | null) => void;
  setUser: (user: AuthUser | null) => void;
  setHydrated: (isHydrated: boolean) => void;
  resetStatus: () => void;
  dismissBiometricPrompt: () => void;
}

export type AuthStore = AuthState & AuthActions;

export const useAuthStore = create<AuthStore>()(
  persist(
    (set, get) => ({
      user: null,
      accessToken: null,
      status: "idle" as AuthStatus,
      error: null,
      isAuthenticated: false,
      isHydrated: false,
      pendingBiometricPrompt: false,

      setHydrated: (isHydrated) => {
        set({ isHydrated });
      },

      setAccessToken: (accessToken) => {
        setApiClientAccessToken(accessToken);
        set({
          accessToken,
          isAuthenticated: accessToken !== null,
        });
      },

      setUser: (user) => {
        set({ user: user ? normalizeAuthUser(user) : null });
      },

      resetStatus: () => {
        set({ status: "idle", error: null });
      },

      dismissBiometricPrompt: () => {
        set({ pendingBiometricPrompt: false });
      },

      login: async (credentials) => {
        set({ status: "loading", error: null });
        try {
          const response = await authApi.login(credentials);
          set(buildAuthenticatedSessionState(response.accessToken, response.user));
          return true;
        } catch (err: unknown) {
          const message = err instanceof Error ? err.message : "Error al iniciar sesión.";
          set(buildFailedAuthState(message));
          return false;
        }
      },

      register: async (data) => {
        set({ status: "loading", error: null });
        try {
          const response = await authApi.register(data);
          set(buildAuthenticatedSessionState(response.accessToken, response.user));
          return true;
        } catch (err: unknown) {
          const message = err instanceof Error ? err.message : "Error al registrar la cuenta.";
          set(buildFailedAuthState(message));
          return false;
        }
      },

      loginWithGoogle: async (data) => {
        set({ status: "loading", error: null });
        try {
          const response = await authApi.loginWithGoogle(data);
          set(buildAuthenticatedSessionState(response.accessToken, response.user));
          return true;
        } catch (err: unknown) {
          const message = err instanceof Error ? err.message : "Error al iniciar sesión con Google.";
          set(buildFailedAuthState(message));
          return false;
        }
      },

      forgotPassword: async (data) => {
        set({ status: "loading", error: null });
        try {
          const response = await authApi.forgotPassword(data);
          set({ status: "success", error: null });
          return { success: true, message: response.message };
        } catch (err: unknown) {
          const message =
            err instanceof Error ? err.message : "Error al solicitar restablecimiento de contraseña.";
          set({ status: "error", error: message });
          return { success: false, message };
        }
      },

      resetPassword: async (data) => {
        set({ status: "loading", error: null });
        try {
          const response = await authApi.resetPassword(data);
          set({ status: "success", error: null });
          return { success: response.success, message: response.message };
        } catch (err: unknown) {
          const message =
            err instanceof Error ? err.message : "Error al restablecer la contraseña.";
          set({ status: "error", error: message });
          return { success: false, message };
        }
      },

      verifyEmail: async (data) => {
        set({ status: "loading", error: null });
        try {
          const response = await authApi.verifyEmail(data);
          const currentUser = get().user;
          if (currentUser) {
            set({
              user: {
                ...currentUser,
                isEmailVerified: true,
                emailVerifiedAt: new Date().toISOString(),
              },
            });
          }
          set({ status: "success", error: null });
          return response;
        } catch (err: unknown) {
          const message =
            err instanceof Error ? err.message : "Error al verificar el correo electrónico.";
          set({ status: "error", error: message });
          throw err;
        }
      },

      resendVerification: async (data) => {
        set({ status: "loading", error: null });
        try {
          const response = await authApi.resendVerification(data);
          set({ status: "success", error: null });
          return response;
        } catch (err: unknown) {
          const message =
            err instanceof Error ? err.message : "Error al reenviar el correo de verificación.";
          set({ status: "error", error: message });
          throw err;
        }
      },

      requestWhatsAppOtp: async (data) => {
        set({ status: "loading", error: null });
        try {
          const response = await authApi.requestWhatsAppOtp(data);
          set({ status: "idle", error: null });
          return response;
        } catch (err: unknown) {
          const message =
            err instanceof Error ? err.message : "Error al solicitar código por WhatsApp.";
          set({ status: "error", error: message });
          throw err;
        }
      },

      verifyWhatsAppOtp: async (data) => {
        set({ status: "loading", error: null });
        try {
          const response = await authApi.verifyWhatsAppOtp(data);
          set(buildAuthenticatedSessionState(response.accessToken, response.user));
          return true;
        } catch (err: unknown) {
          const message =
            err instanceof Error ? err.message : "Código de verificación inválido o expirado.";
          set({ status: "error", error: message });
          return false;
        }
      },

      createWhatsAppChallenge: async (data = {}) => {
        set({ error: null });
        return authApi.createWhatsAppChallenge(data);
      },

      pollWhatsAppChallenge: async (challengeId, tenantSlug) => {
        const response = await authApi.pollWhatsAppChallenge(challengeId, tenantSlug);
        if (response.status === "authenticated" && response.accessToken && response.user) {
          set(buildAuthenticatedSessionState(response.accessToken, response.user));
        }
        return response;
      },

      exchangeWhatsAppMagicLink: async (data) => {
        set({ status: "loading", error: null });
        try {
          const response = await authApi.exchangeWhatsAppMagicLink(data);
          set(buildAuthenticatedSessionState(response.accessToken, response.user));
          return response;
        } catch (err: unknown) {
          const message =
            err instanceof Error ? err.message : "El enlace de acceso de WhatsApp es inválido o ha expirado.";
          set({ status: "error", error: message });
          return null;
        }
      },

      logout: async () => {
        try {
          await authApi.logout();
        } catch {
          // Si el logout remoto falla por red, se limpia de todas formas el estado local
        } finally {
          setApiClientAccessToken(null);
          if (typeof window !== "undefined") {
            if (isPlatformHost(window.location.hostname)) {
              setApiClientTenantSlug(null);
            }
            localStorage.removeItem(SESSION_STORAGE_KEY);
          }

          set({
            user: null,
            accessToken: null,
            isAuthenticated: false,
            status: "idle",
            error: null,
            pendingBiometricPrompt: false,
          });
        }
      },

      checkAuth: async (forceRefresh = false) => {
        if (inFlightCheckAuthPromise) {
          return inFlightCheckAuthPromise;
        }

        const runCheckAuth = async (): Promise<boolean> => {
          // 0. Si el store no se ha hidratado aún en el cliente, esperar rehidratación
          if (typeof window !== "undefined" && !get().isHydrated) {
            try {
              await useAuthStore.persist.rehydrate();
            } catch {
              // Continuar con el estado actual
            }
          }

          // 1. Si ya tiene accessToken en memoria y usuario activo, y NO está expirado (y no se forzó refresh), la sesión es válida
          const currentToken = get().accessToken;
          if (!forceRefresh && currentToken && get().user && !isJwtExpired(currentToken)) {
            setApiClientAccessToken(currentToken);
            return true;
          }

          // 2. Si no existe indicador de sesión previa en el navegador, no llamar a /refresh
          // para evitar errores 401 innecesarios en la consola de usuarios no autenticados
          if (typeof window !== "undefined") {
            const hasSession = localStorage.getItem(SESSION_STORAGE_KEY);
            if (!hasSession && !get().isAuthenticated && !get().user) {
              setApiClientAccessToken(null);
              set({
                user: null,
                accessToken: null,
                isAuthenticated: false,
                status: "idle",
                error: null,
              });
              return false;
            }
          }

          set({ status: "loading" });
          try {
            const refreshResponse = await authApi.refresh();
            const fallbackUser = get().user;
            const resolvedUser = refreshResponse.user
              ? normalizeAuthUser(refreshResponse.user)
              : fallbackUser;

            setApiClientAccessToken(refreshResponse.accessToken);
            if (typeof window !== "undefined") {
              localStorage.setItem(SESSION_STORAGE_KEY, "1");
            }

            set({
              user: resolvedUser,
              accessToken: refreshResponse.accessToken,
              isAuthenticated: true,
              status: "idle",
              error: null,
            });
            return true;
          } catch (err: unknown) {
            // Solo limpiar la sesión si el backend rechazó explícitamente el refresh (401/403).
            // Si falló por red caída o reinicio temporal del servidor, conservar el estado para reintentar luego.
            const isAuthRejection =
              err instanceof ApiClientError &&
              (err.status === 401 || err.status === 403);

            if (isAuthRejection) {
              setApiClientAccessToken(null);
              if (typeof window !== "undefined") {
                localStorage.removeItem(SESSION_STORAGE_KEY);
              }

              set({
                user: null,
                accessToken: null,
                isAuthenticated: false,
                status: "idle",
                error: null,
                pendingBiometricPrompt: false,
              });
            } else {
              set({ status: "idle" });
            }

            return false;
          }
        };

        const activePromise = runCheckAuth().finally(() => {
          if (inFlightCheckAuthPromise === activePromise) {
            inFlightCheckAuthPromise = null;
          }
        });
        inFlightCheckAuthPromise = activePromise;
        return activePromise;
      },
    }),
    {
      name: "delivery_auth_session",
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({
        user: state.user,
        isAuthenticated: state.isAuthenticated,
        accessToken: state.accessToken,
      }),
      onRehydrateStorage: () => (state) => {
        if (state) {
          state.isHydrated = true;
          if (state.accessToken) {
            setApiClientAccessToken(state.accessToken);
          }
        }
      },
    }
  )
);

if (typeof window !== "undefined") {
  registerApiClientTokenRefresh(async (forceRefresh = false) => {
    const ok = await useAuthStore.getState().checkAuth(forceRefresh);
    return ok ? useAuthStore.getState().accessToken : null;
  });

  useAuthStore.persist?.onFinishHydration?.(() => {
    useAuthStore.setState({ isHydrated: true });
    const currentToken = useAuthStore.getState().accessToken;
    if (currentToken) {
      setApiClientAccessToken(currentToken);
    }
  });
}

