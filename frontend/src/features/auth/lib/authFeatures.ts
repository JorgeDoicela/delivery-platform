/**
 * Feature flags de autenticación del frontend.
 * El acceso y registro con WhatsApp permanece oculto por defecto hasta que
 * el número de WhatsApp Business cuente con aprobación activa en Meta
 * (`NEXT_PUBLIC_ENABLE_WHATSAPP_AUTH=true`).
 */
export const isWhatsAppAuthEnabled =
  process.env.NEXT_PUBLIC_ENABLE_WHATSAPP_AUTH === "true";
