import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { BiometricEnrollmentModal } from "./BiometricEnrollmentModal";
import { useAuthStore } from "../store/useAuthStore";
import { webauthnApi } from "../api/webauthnApi";
import type { AuthUser } from "../types";

const mockRegisterPasskey = vi.fn();
const mockClearError = vi.fn();

vi.mock("../lib/usePasskeyAuth", () => ({
  usePasskeyAuth: () => ({
    isSupported: true,
    isLoading: false,
    error: null,
    clearError: mockClearError,
    loginWithPasskey: vi.fn(),
    registerPasskey: mockRegisterPasskey,
  }),
}));

vi.mock("@/features/tenant", () => ({
  useCurrentTenantQuery: () => ({
    data: { slug: "la-granjita", name: "La Granjita" },
  }),
}));

vi.mock("../api/webauthnApi", () => ({
  webauthnApi: {
    getCredentials: vi.fn(),
  },
}));

const MOCK_USER: AuthUser = {
  id: "user-123",
  email: "jorge@example.com",
  fullName: "Jorge Doicela",
  role: "Customer",
  tenantId: "tenant-1",
  tenantSlug: "la-granjita",
  branchId: null,
  isActive: true,
};

async function flushMicrotasks() {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
}

describe("BiometricEnrollmentModal", () => {
  let container: HTMLDivElement;
  let root: ReturnType<typeof createRoot>;

  beforeEach(() => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    vi.clearAllMocks();
    localStorage.clear();

    useAuthStore.setState({
      user: null,
      accessToken: null,
      isAuthenticated: false,
      status: "idle",
      error: null,
      pendingBiometricPrompt: false,
    });

    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
  });

  it("muestra el modal tras el login cuando el usuario no tiene credenciales biométricas", async () => {
    vi.mocked(webauthnApi.getCredentials).mockResolvedValueOnce([]);

    useAuthStore.setState({
      user: MOCK_USER,
      accessToken: "jwt-token",
      isAuthenticated: true,
      pendingBiometricPrompt: true,
    });

    await act(async () => {
      root.render(<BiometricEnrollmentModal />);
    });
    await flushMicrotasks();

    const dialog = container.querySelector('[role="dialog"]');
    expect(dialog).not.toBeNull();
    expect(container.textContent).toContain("¿Activar ingreso biométrico?");
    expect(container.textContent).toContain("Activar biometría");
    expect(container.textContent).toContain("puedes activarlo después");
  });

  it("no muestra el modal si el usuario ya tiene una passkey registrada", async () => {
    vi.mocked(webauthnApi.getCredentials).mockResolvedValueOnce([
      {
        id: "cred-1",
        friendlyName: "Mi equipo",
        attestationFormat: "none",
        createdAt: new Date().toISOString(),
        signCount: 1,
      },
    ]);

    useAuthStore.setState({
      user: MOCK_USER,
      accessToken: "jwt-token",
      isAuthenticated: true,
      pendingBiometricPrompt: true,
    });

    await act(async () => {
      root.render(<BiometricEnrollmentModal />);
    });
    await flushMicrotasks();

    expect(container.querySelector('[role="dialog"]')).toBeNull();
    expect(useAuthStore.getState().pendingBiometricPrompt).toBe(false);
  });

  it("no muestra el modal si el usuario eligió no volver a preguntar en este dispositivo", async () => {
    localStorage.setItem("mesafy_biometric_prompt_optout_user-123", "1");

    useAuthStore.setState({
      user: MOCK_USER,
      accessToken: "jwt-token",
      isAuthenticated: true,
      pendingBiometricPrompt: true,
    });

    await act(async () => {
      root.render(<BiometricEnrollmentModal />);
    });
    await flushMicrotasks();

    expect(webauthnApi.getCredentials).not.toHaveBeenCalled();
    expect(container.querySelector('[role="dialog"]')).toBeNull();
    expect(useAuthStore.getState().pendingBiometricPrompt).toBe(false);
  });

  it("registra la biometría y muestra la pantalla de éxito al confirmar", async () => {
    vi.mocked(webauthnApi.getCredentials).mockResolvedValueOnce([]);
    mockRegisterPasskey.mockResolvedValueOnce({
      id: "cred-new",
      friendlyName: "Windows",
      attestationFormat: "none",
      createdAt: new Date().toISOString(),
      signCount: 0,
    });

    useAuthStore.setState({
      user: MOCK_USER,
      accessToken: "jwt-token",
      isAuthenticated: true,
      pendingBiometricPrompt: true,
    });

    await act(async () => {
      root.render(<BiometricEnrollmentModal />);
    });
    await flushMicrotasks();

    const activateBtn = Array.from(container.querySelectorAll("button")).find((btn) =>
      btn.textContent?.includes("Activar biometría")
    );
    expect(activateBtn).toBeDefined();

    await act(async () => {
      activateBtn!.click();
    });
    await flushMicrotasks();

    expect(mockRegisterPasskey).toHaveBeenCalledTimes(1);
    expect(container.textContent).toContain("Biometría activada");
  });

  it("cierra el modal y limpia el trigger al pulsar Hacerlo después", async () => {
    vi.mocked(webauthnApi.getCredentials).mockResolvedValueOnce([]);

    useAuthStore.setState({
      user: MOCK_USER,
      accessToken: "jwt-token",
      isAuthenticated: true,
      pendingBiometricPrompt: true,
    });

    await act(async () => {
      root.render(<BiometricEnrollmentModal />);
    });
    await flushMicrotasks();

    const laterBtn = Array.from(container.querySelectorAll("button")).find((btn) =>
      btn.textContent?.includes("Hacerlo después")
    );
    expect(laterBtn).toBeDefined();

    await act(async () => {
      laterBtn!.click();
    });

    expect(container.querySelector('[role="dialog"]')).toBeNull();
    expect(useAuthStore.getState().pendingBiometricPrompt).toBe(false);
  });
});
