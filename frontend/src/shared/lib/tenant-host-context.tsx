"use client";

import React, { createContext, useContext } from "react";
import { useIsMounted } from "@/shared/hooks/useIsMounted";

const TenantHostContext = createContext<string>("localhost");

export function TenantHostProvider({
  host,
  children,
}: {
  host: string;
  children: React.ReactNode;
}) {
  return React.createElement(TenantHostContext.Provider, { value: host }, children);
}

export function useTenantHost(): string {
  const serverHost = useContext(TenantHostContext);
  const isMounted = useIsMounted();
  if (isMounted && typeof window !== "undefined") {
    return window.location.hostname;
  }
  return serverHost || "localhost";
}
