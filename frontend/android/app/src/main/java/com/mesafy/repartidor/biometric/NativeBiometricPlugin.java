package com.mesafy.repartidor.biometric;

import android.os.Build;
import android.util.Log;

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
    private static final String TAG = "MesafyBiometric";
    private static final int BIOMETRIC_ONLY =
        BiometricManager.Authenticators.BIOMETRIC_STRONG
            | BiometricManager.Authenticators.BIOMETRIC_WEAK;
    private static final int BIOMETRIC_OR_DEVICE =
        BIOMETRIC_ONLY | BiometricManager.Authenticators.DEVICE_CREDENTIAL;

    private BiometricVault vault;

    @Override
    public void load() {
        super.load();
        vault = new BiometricVault(getContext());
    }

    private int resolveSupportedAuthenticators() {
        BiometricManager manager = BiometricManager.from(getContext());
        int bioStatus = manager.canAuthenticate(BIOMETRIC_ONLY);
        if (bioStatus == BiometricManager.BIOMETRIC_SUCCESS) {
            return BIOMETRIC_ONLY;
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            int deviceStatus = manager.canAuthenticate(BIOMETRIC_OR_DEVICE);
            if (deviceStatus == BiometricManager.BIOMETRIC_SUCCESS) {
                return BIOMETRIC_OR_DEVICE;
            }
            Log.i(TAG, "canAuthenticate bioStatus=" + bioStatus + " deviceStatus=" + deviceStatus);
        } else {
            Log.i(TAG, "canAuthenticate bioStatus=" + bioStatus);
        }
        return 0;
    }

    @PluginMethod
    public void isAvailable(PluginCall call) {
        int authenticators = resolveSupportedAuthenticators();
        boolean available = authenticators != 0;
        boolean hasCreds = vault.hasCredentials();
        Log.i(TAG, "isAvailable -> available=" + available + " hasCredentials=" + hasCreds);

        JSObject result = new JSObject();
        result.put("available", available);
        result.put("hasCredentials", hasCreds);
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

        final int authenticators = resolveSupportedAuthenticators();
        if (authenticators == 0) {
            call.reject("Configura una huella, rostro o PIN de pantalla en tu teléfono primero.");
            return;
        }

        FragmentActivity activity = getActivity();
        if (activity == null) {
            call.reject("Actividad Android no disponible.");
            return;
        }

        activity.runOnUiThread(() -> showPrompt(activity, authenticators, title, subtitle, new Runnable() {
            @Override
            public void run() {
                try {
                    vault.save(email, password, tenantSlug);
                    Log.i(TAG, "Credenciales biométricas guardadas cifradas para " + email);
                    JSObject res = new JSObject();
                    res.put("saved", true);
                    call.resolve(res);
                } catch (Exception ex) {
                    Log.e(TAG, "Error guardando credencial cifrada", ex);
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

        final int authenticators = resolveSupportedAuthenticators();
        if (authenticators == 0) {
            call.reject("No hay biometría ni bloqueo de pantalla activo en este teléfono.");
            return;
        }

        final String title = call.getString("title", "Iniciar sesión");
        final String subtitle = call.getString("subtitle", "Usa tu huella o rostro para ingresar.");

        FragmentActivity activity = getActivity();
        if (activity == null) {
            call.reject("Actividad Android no disponible.");
            return;
        }

        activity.runOnUiThread(() -> showPrompt(activity, authenticators, title, subtitle, new Runnable() {
            @Override
            public void run() {
                try {
                    JSONObject data = vault.load();
                    if (data == null) {
                        call.reject("No se encontraron credenciales guardadas.");
                        return;
                    }
                    Log.i(TAG, "Autenticación biométrica exitosa para " + data.optString("email", ""));
                    JSObject res = new JSObject();
                    res.put("email", data.optString("email", ""));
                    res.put("password", data.optString("password", ""));
                    res.put("tenantSlug", data.optString("tenantSlug", ""));
                    call.resolve(res);
                } catch (Exception ex) {
                    Log.e(TAG, "Error descifrando credencial biométrica", ex);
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
        int authenticators,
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
                    Log.i(TAG, "BiometricPrompt error " + errorCode + ": " + errString);
                    call.reject(errString.toString());
                }

                @Override
                public void onAuthenticationFailed() {
                    super.onAuthenticationFailed();
                }
            }
        );

        BiometricPrompt.PromptInfo.Builder builder = new BiometricPrompt.PromptInfo.Builder()
            .setTitle(title)
            .setSubtitle(subtitle)
            .setAllowedAuthenticators(authenticators);

        if ((authenticators & BiometricManager.Authenticators.DEVICE_CREDENTIAL) == 0) {
            builder.setNegativeButtonText("Cancelar");
        }

        prompt.authenticate(builder.build());
    }
}
