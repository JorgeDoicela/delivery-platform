"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, AlertCircle, Eye, EyeOff } from "lucide-react";
import { registerSchema, type RegisterFormData } from "../schemas/registerSchema";
import { useAuthStore } from "../store/useAuthStore";
import { useCurrentTenantQuery, useTenantStore } from "@/features/tenant";
import { resolvePostLoginRedirect } from "../lib/redirectByRole";
import { GoogleSignInButton } from "./GoogleSignInButton";
import { WhatsAppSignInButton } from "./WhatsAppSignInButton";
import { isWhatsAppAuthEnabled } from "../lib/authFeatures";
import { PhoneNumberInput } from "@/shared/components";
import { useTenantRoutes, resolveTenantRouting } from "@/shared/lib/tenant-routing";

interface RegisterFormProps {
  redirectUrl?: string;
  embedded?: boolean;
  onSuccess?: () => void;
  onSwitchToLogin?: () => void;
}

export function RegisterForm({
  redirectUrl,
  embedded = false,
  onSuccess,
  onSwitchToLogin,
}: RegisterFormProps) {
  const router = useRouter();
  const registerAction = useAuthStore((s) => s.register);
  const { data: tenant } = useCurrentTenantQuery();
  const routes = useTenantRoutes(tenant?.slug);
  const brandName = routes.isPlatformRoot ? "Mesafy" : (tenant?.name || "Mesafy");
  const brandTagline = routes.isPlatformRoot ? "Plataforma Gastronómica" : (tenant?.tagline || "Pedidos en línea");
  const brandLogo = routes.isPlatformRoot
    ? "/images/shared/placeholders/logo-default.png"
    : (tenant?.logoUrl || "/images/shared/placeholders/logo-default.png");

  const [formError, setFormError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const {
    register,
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterFormData>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      email: "",
      phone: "",
      password: "",
      confirmPassword: "",
    },
  });

  const onSubmit = async (data: RegisterFormData) => {
    setFormError(null);
    const activeTenantSlug = routes.isPlatformRoot
      ? undefined
      : (tenant?.slug || useTenantStore.getState().tenantSlug || undefined);

    const success = await registerAction({
      email: data.email,
      password: data.password,
      fullName: data.fullName,
      phone: data.phone,
      tenantSlug: activeTenantSlug,
    });

    if (success) {
      if (onSuccess) {
        onSuccess();
      }

      const loggedUser = useAuthStore.getState().user;
      const tenantSlug = loggedUser?.tenantSlug || activeTenantSlug || undefined;
      const routing = resolveTenantRouting({
        explicitSlug: tenantSlug,
        pathname: typeof window !== "undefined" ? window.location.pathname : "/",
        hostname: typeof window !== "undefined" ? window.location.hostname : undefined,
      });

      const destination = resolvePostLoginRedirect({
        user: loggedUser,
        redirectUrl,
        routing,
      });

      if (
        typeof window !== "undefined" &&
        window.location.pathname === destination
      ) {
        router.replace(destination);
      } else {
        router.push(destination);
      }
      router.refresh();
    } else {
      const currentError = useAuthStore.getState().error;
      setFormError(
        currentError || "No se pudo completar el registro. Intenta de nuevo más tarde."
      );
    }
  };

  const containerClasses = embedded
    ? "space-y-4 w-full max-w-md mx-auto"
    : "space-y-5 w-full max-w-md bg-surface-card border border-surface-border text-text-strong rounded-3xl p-7 sm:p-9 shadow-xl shadow-black/10 mx-auto";

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className={containerClasses}>
      {/* Cabecera en modo independiente */}
      {!embedded && (
        <>
          <div className="flex flex-col items-center text-center">
            <div className="relative w-14 h-14 mb-3 drop-shadow-sm">
              <Image
                src={brandLogo}
                alt={`Logo ${brandName}`}
                width={56}
                height={56}
                priority
                className="w-full h-full object-contain"
              />
            </div>
            <h1
              data-display-brand
              className="text-3xl font-black text-text-strong uppercase tracking-tight font-display leading-none"
            >
              {brandName}
            </h1>
            <span className="text-[11px] font-bold text-text-subtle uppercase tracking-widest block mt-1 font-mono">
              {brandTagline} • Registro de Cuenta
            </span>
          </div>
        </>
      )}

      {/* Alerta de Error */}
      {formError && (
        <div
          role="alert"
          aria-live="polite"
          className="bg-surface-canvas border border-surface-border text-text-strong text-xs p-3.5 rounded-2xl flex items-start gap-2.5 animate-fadeIn"
        >
          <AlertCircle className="w-4 h-4 shrink-0 text-brand-primary mt-0.5" />
          <div className="leading-relaxed font-medium">{formError}</div>
        </div>
      )}

      {/* Correo Electrónico */}
      <div className="space-y-1.5">
        <label
          htmlFor="reg-email"
          className="block text-[11px] font-bold text-text-base uppercase tracking-wider"
        >
          Correo Electrónico <span className="text-brand-primary">*</span>
        </label>
        <input
          id="reg-email"
          type="email"
          autoComplete="email"
          disabled={isSubmitting}
          aria-invalid={Boolean(errors.email)}
          aria-describedby={errors.email ? "reg-email-error" : undefined}
          {...register("email")}
          placeholder="usuario@dominio.com"
          className="w-full min-h-[46px] px-4 py-2 bg-surface-canvas border border-surface-border hover:border-surface-border/80 focus:bg-surface-card focus:border-brand-primary focus:ring-1 focus:ring-brand-primary focus:outline-none rounded-xl text-sm text-text-strong placeholder:text-text-subtle transition-all disabled:opacity-50 shadow-2xs outline-none"
        />
        {errors.email && (
          <p id="reg-email-error" className="text-xs text-red-600 font-medium">
            {errors.email.message}
          </p>
        )}
      </div>

      {/* Teléfono de Contacto */}
      <Controller
        name="phone"
        control={control}
        render={({ field }) => (
          <PhoneNumberInput
            id="reg-phone"
            name={field.name}
            label="Teléfono Celular"
            required
            disabled={isSubmitting}
            value={field.value}
            onChange={field.onChange}
            onBlur={field.onBlur}
            error={errors.phone?.message}
          />
        )}
      />

      {/* Contraseña */}
      <div className="space-y-1.5">
        <label
          htmlFor="reg-password"
          className="block text-[11px] font-bold text-text-base uppercase tracking-wider"
        >
          Contraseña <span className="text-brand-primary">*</span>
        </label>
        <div className="relative">
          <input
            id="reg-password"
            type={showPassword ? "text" : "password"}
            autoComplete="new-password"
            disabled={isSubmitting}
            aria-invalid={Boolean(errors.password)}
            aria-describedby={errors.password ? "reg-password-error" : undefined}
            {...register("password")}
            placeholder="Mínimo 6 caracteres"
            className="w-full min-h-[46px] pl-4 pr-11 py-2 bg-surface-canvas border border-surface-border hover:border-surface-border/80 focus:bg-surface-card focus:border-brand-primary focus:ring-1 focus:ring-brand-primary focus:outline-none rounded-xl text-sm text-text-strong placeholder:text-text-subtle transition-all disabled:opacity-50 shadow-2xs outline-none"
          />
          <button
            type="button"
            onClick={() => setShowPassword((prev) => !prev)}
            aria-label={showPassword ? "Ocultar contraseña" : "Ver contraseña"}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-text-subtle hover:text-text-strong hover:bg-surface-card-hover transition-colors cursor-pointer"
          >
            {showPassword ? (
              <EyeOff className="w-4 h-4 stroke-[1.8]" />
            ) : (
              <Eye className="w-4 h-4 stroke-[1.8]" />
            )}
          </button>
        </div>
        {errors.password && (
          <p id="reg-password-error" className="text-xs text-red-600 font-medium">
            {errors.password.message}
          </p>
        )}
      </div>

      {/* Confirmar Contraseña */}
      <div className="space-y-1.5">
        <label
          htmlFor="reg-confirmPassword"
          className="block text-[11px] font-bold text-text-base uppercase tracking-wider"
        >
          Confirmar Contraseña <span className="text-brand-primary">*</span>
        </label>
        <div className="relative">
          <input
            id="reg-confirmPassword"
            type={showConfirmPassword ? "text" : "password"}
            autoComplete="new-password"
            disabled={isSubmitting}
            aria-invalid={Boolean(errors.confirmPassword)}
            aria-describedby={errors.confirmPassword ? "reg-confirmPassword-error" : undefined}
            {...register("confirmPassword")}
            placeholder="Repite la contraseña"
            className="w-full min-h-[46px] pl-4 pr-11 py-2 bg-surface-canvas border border-surface-border hover:border-surface-border/80 focus:bg-surface-card focus:border-brand-primary focus:ring-1 focus:ring-brand-primary focus:outline-none rounded-xl text-sm text-text-strong placeholder:text-text-subtle transition-all disabled:opacity-50 shadow-2xs outline-none"
          />
          <button
            type="button"
            onClick={() => setShowConfirmPassword((prev) => !prev)}
            aria-label={showConfirmPassword ? "Ocultar contraseña" : "Ver contraseña"}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-text-subtle hover:text-text-strong hover:bg-surface-card-hover transition-colors cursor-pointer"
          >
            {showConfirmPassword ? (
              <EyeOff className="w-4 h-4 stroke-[1.8]" />
            ) : (
              <Eye className="w-4 h-4 stroke-[1.8]" />
            )}
          </button>
        </div>
        {errors.confirmPassword && (
          <p id="reg-confirmPassword-error" className="text-xs text-red-600 font-medium">
            {errors.confirmPassword.message}
          </p>
        )}
      </div>

      {/* Botón de Registro */}
      <button
        type="submit"
        disabled={isSubmitting}
        className="w-full min-h-[48px] bg-brand-primary hover:bg-brand-primary-hover active:scale-95 text-white font-black text-sm uppercase tracking-wider font-display rounded-full shadow-md shadow-brand-primary/20 transition-all flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer pt-0.5 mt-2"
      >
        {isSubmitting ? (
          <>
            <Loader2 className="w-4 h-4 animate-spin text-white" />
            <span>Creando Cuenta...</span>
          </>
        ) : (
          <span>Registrarme y Continuar</span>
        )}
      </button>

      {/* Separador Visual de Métodos Rápidos */}
      <div className="relative flex items-center justify-center">
        <div className="border-t border-surface-border w-full" />
        <span className="bg-surface-card px-3 text-[11px] font-bold text-text-subtle uppercase tracking-wider shrink-0">
          O regístrate con
        </span>
        <div className="border-t border-surface-border w-full" />
      </div>

      <div className="space-y-2.5">
        {isWhatsAppAuthEnabled && (
          <WhatsAppSignInButton redirectUrl={redirectUrl} mode="register" />
        )}
        <GoogleSignInButton redirectUrl={redirectUrl} />
      </div>

      {/* Enlace alternativo para iniciar sesión */}
      <div className="pt-2 text-center">
        <p className="text-xs text-text-muted font-sans">
          ¿Ya tienes una cuenta registrada?{" "}
          {onSwitchToLogin ? (
            <button
              type="button"
              onClick={onSwitchToLogin}
              className="font-bold text-brand-primary hover:underline cursor-pointer"
            >
              Inicia sesión aquí
            </button>
          ) : (
            <Link
              href={routes.getLoginHref({ tab: "login", redirect: redirectUrl })}
              className="font-bold text-brand-primary hover:underline"
            >
              Inicia sesión aquí
            </Link>
          )}
        </p>
      </div>
    </form>
  );
}

