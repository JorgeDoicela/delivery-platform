package com.mesafy.repartidor.biometric;

import androidx.annotation.NonNull;
import androidx.biometric.BiometricManager;
import androidx.biometric.BiometricPrompt;
import androidx.core.content.ContextCompat;
import androidx.fragment.app.FragmentActivity;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONObject;

import java.util.concurrent.Executor;

/**
 * Plugin nativo de Capacitor 8 para autenticación biométrica con Android BiometricPrompt
 * (huella dactilar, reconocimiento facial y credencial del dispositivo) + bóveda AES-256-GCM.
 */
@CapacitorPlugin(name = "NativeBiometric")
public class NativeBiometricPlugin extends Plugin {
    private static final int AUTHENTICATORS =
        BiometricManager.Authenticators.BIOMETRIC_STRONG
            | BiometricManager.Authenticators.BIOMETRIC_WEAK;

    private BiometricVault vault;

    @Override
    public void load() {
        super.load();
        vault = new BiometricVault(getContext());
    }

    @PluginMethod
    public void isAvailable(PluginCall call) {
        BiometricManager manager = BiometricManager.from(getContext());
        int status = manager.canAuthenticate(AUTHENTICATORS);
        boolean available = status == BiometricManager.BIOMETRIC_SUCCESS;

        JSObject result = new JSObject();
        result.put("available", available);
        result.put("hasCredentials", vault.hasCredentials());
        result.put("email", vault.getEmailHint());
        call.resolve(result);
    }

    @PluginMethod
    public void saveCredentials(PluginCall call) {
        final String email = call.getString("email", "").trim();
        final String password = call.getString("password", "");
        final String tenantSlug = call.getString("tenantSlug", "");
        final String title = call.getString("title", "Activar acceso biométrico");
        final String subtitle = call.getString("subtitle", "Confirma tu huella o rostro para guardar el acceso en este teléfono.");

        if (email.isEmpty() || password.isEmpty()) {
            call.reject("Correo y contraseña requeridos para activar la biometría.");
            return;
        }

        FragmentActivity activity = getActivity();
        if (activity == null) {
            call.reject("Actividad Android no disponible.");
            return;
        }

        activity.runOnUiThread(() -> showPrompt(activity, title, subtitle, new Runnable() {
            @Override
            public void run() {
                try {
                    vault.save(email, password, tenantSlug);
                    JSObject res = new JSObject();
                    res.put("saved", true);
                    call.resolve(res);
                } catch (Exception ex) {
                    call.reject("No se pudo guardar la credencial cifrada: " + ex.getMessage());
                }
            }
        }, call));
    }

    @PluginMethod
    public void authenticate(PluginCall call) {
        if (!vault.hasCredentials()) {
            call.reject("No hay un acceso biométrico configurado en este teléfono.");
            return;
        }

        final String title = call.getString("title", "Iniciar sesión");
        final String subtitle = call.getString("subtitle", "Usa tu huella o rostro para ingresar.");

        FragmentActivity activity = getActivity();
        if (activity == null) {
            call.reject("Actividad Android no disponible.");
            return;
        }

        activity.runOnUiThread(() -> showPrompt(activity, title, subtitle, new Runnable() {
            @Override
            public void run() {
                try {
                    JSONObject data = vault.load();
                    if (data == null) {
                        call.reject("No se encontraron credenciales guardadas.");
                        return;
                    }
                    JSObject res = new JSObject();
                    res.put("email", data.optString("email", ""));
                    res.put("password", data.optString("password", ""));
                    res.put("tenantSlug", data.optString("tenantSlug", ""));
                    call.resolve(res);
                } catch (Exception ex) {
                    vault.clear();
                    call.reject("La credencial biométrica expiró. Inicia sesión con tu contraseña.");
                }
            }
        }, call));
    }

    @PluginMethod
    public void clearCredentials(PluginCall call) {
        vault.clear();
        JSObject res = new JSObject();
        res.put("cleared", true);
        call.resolve(res);
    }

    private void showPrompt(
        FragmentActivity activity,
        String title,
        String subtitle,
        Runnable onSuccess,
        PluginCall call
    ) {
        Executor executor = ContextCompat.getMainExecutor(activity);
        BiometricPrompt prompt = new BiometricPrompt(
            activity,
            executor,
            new BiometricPrompt.AuthenticationCallback() {
                @Override
                public void onAuthenticationSucceeded(@NonNull BiometricPrompt.AuthenticationResult result) {
                    super.onAuthenticationSucceeded(result);
                    onSuccess.run();
                }

                @Override
                public void onAuthenticationError(int errorCode, @NonNull CharSequence errString) {
                    super.onAuthenticationError(errorCode, errString);
                    call.reject(errString.toString());
                }

                @Override
                public void onAuthenticationFailed() {
                    super.onAuthenticationFailed();
                    // Android mantiene el diálogo abierto para reintentar automáticamente
                }
            }
        );

        BiometricPrompt.PromptInfo promptInfo = new BiometricPrompt.PromptInfo.Builder()
            .setTitle(title)
            .setSubtitle(subtitle)
            .setNegativeButtonText("Cancelar")
            .setAllowedAuthenticators(AUTHENTICATORS)
            .build();

        prompt.authenticate(promptInfo);
    }
}
