package com.mesafy.repartidor.location;

import android.Manifest;
import android.content.Intent;
import android.os.Build;

import androidx.core.content.ContextCompat;

import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import java.lang.ref.WeakReference;

/**
 * Plugin nativo de Capacitor 8 que expone el Foreground Service de ubicación
 * al frontend Next.js para transmisiones GPS en segundo plano.
 */
@CapacitorPlugin(
    name = "BackgroundLocation",
    permissions = {
        @Permission(
            alias = "location",
            strings = {
                Manifest.permission.ACCESS_FINE_LOCATION,
                Manifest.permission.ACCESS_COARSE_LOCATION
            }
        ),
        @Permission(
            alias = "notifications",
            strings = {
                Manifest.permission.POST_NOTIFICATIONS
            }
        )
    }
)
public class BackgroundLocationPlugin extends Plugin {
    private static WeakReference<BackgroundLocationPlugin> activeInstance = new WeakReference<>(null);

    @Override
    public void load() {
        super.load();
        activeInstance = new WeakReference<>(this);
    }

    public static void emitLocationToWeb(double latitude, double longitude, Double heading, long timestampMs) {
        BackgroundLocationPlugin plugin = activeInstance.get();
        if (plugin == null) return;

        JSObject payload = new JSObject();
        payload.put("latitude", latitude);
        payload.put("longitude", longitude);
        if (heading != null) {
            payload.put("heading", heading);
        }
        payload.put("timestamp", timestampMs);
        plugin.notifyListeners("locationUpdate", payload);
    }

    public static void emitSyncSuccessToWeb(long timestampMs) {
        BackgroundLocationPlugin plugin = activeInstance.get();
        if (plugin == null) return;

        JSObject payload = new JSObject();
        payload.put("syncedAt", timestampMs);
        plugin.notifyListeners("locationSynced", payload);
    }

    @PluginMethod
    public void start(PluginCall call) {
        if (getPermissionState("location") != PermissionState.GRANTED) {
            requestPermissionForAlias("location", call, "locationPermissionsCallback");
            return;
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
            && getPermissionState("notifications") != PermissionState.GRANTED) {
            requestPermissionForAlias("notifications", call, "notificationPermissionsCallback");
            return;
        }

        launchForegroundService(call);
    }

    @PermissionCallback
    private void locationPermissionsCallback(PluginCall call) {
        if (getPermissionState("location") != PermissionState.GRANTED) {
            call.reject("Permiso de ubicación denegado por el usuario.");
            return;
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
            && getPermissionState("notifications") != PermissionState.GRANTED) {
            requestPermissionForAlias("notifications", call, "notificationPermissionsCallback");
            return;
        }

        launchForegroundService(call);
    }

    @PermissionCallback
    private void notificationPermissionsCallback(PluginCall call) {
        // Aunque se deniegue la notificación en Android 13+, el Foreground Service de ubicación sigue operando
        launchForegroundService(call);
    }

    private void launchForegroundService(PluginCall call) {
        Intent serviceIntent = new Intent(getContext(), DriverLocationForegroundService.class);
        serviceIntent.setAction(DriverLocationForegroundService.ACTION_START);
        populateIntentExtras(serviceIntent, call);

        ContextCompat.startForegroundService(getContext(), serviceIntent);

        JSObject result = new JSObject();
        result.put("running", true);
        call.resolve(result);
    }

    @PluginMethod
    public void updateSession(PluginCall call) {
        if (!DriverLocationForegroundService.isRunning()) {
            JSObject result = new JSObject();
            result.put("running", false);
            call.resolve(result);
            return;
        }

        Intent serviceIntent = new Intent(getContext(), DriverLocationForegroundService.class);
        serviceIntent.setAction(DriverLocationForegroundService.ACTION_UPDATE_SESSION);
        populateIntentExtras(serviceIntent, call);
        getContext().startService(serviceIntent);

        JSObject result = new JSObject();
        result.put("running", true);
        call.resolve(result);
    }

    @PluginMethod
    public void stop(PluginCall call) {
        Intent serviceIntent = new Intent(getContext(), DriverLocationForegroundService.class);
        serviceIntent.setAction(DriverLocationForegroundService.ACTION_STOP);
        getContext().startService(serviceIntent);

        JSObject result = new JSObject();
        result.put("running", false);
        call.resolve(result);
    }

    @PluginMethod
    public void isRunning(PluginCall call) {
        JSObject result = new JSObject();
        result.put("running", DriverLocationForegroundService.isRunning());
        call.resolve(result);
    }

    private void populateIntentExtras(Intent intent, PluginCall call) {
        String apiBaseUrl = call.getString("apiBaseUrl");
        if (apiBaseUrl != null) {
            intent.putExtra(DriverLocationForegroundService.EXTRA_API_BASE_URL, apiBaseUrl);
        }

        String accessToken = call.getString("accessToken");
        if (accessToken != null) {
            intent.putExtra(DriverLocationForegroundService.EXTRA_ACCESS_TOKEN, accessToken);
        }

        String tenantSlug = call.getString("tenantSlug");
        if (tenantSlug != null) {
            intent.putExtra(DriverLocationForegroundService.EXTRA_TENANT_SLUG, tenantSlug);
        }

        String driverId = call.getString("driverId");
        if (driverId != null) {
            intent.putExtra(DriverLocationForegroundService.EXTRA_DRIVER_ID, driverId);
        }

        String orderId = call.getString("orderId");
        if (orderId != null) {
            intent.putExtra(DriverLocationForegroundService.EXTRA_ORDER_ID, orderId);
        }

        Integer intervalMs = call.getInt("intervalMs");
        if (intervalMs != null && intervalMs > 0) {
            intent.putExtra(DriverLocationForegroundService.EXTRA_INTERVAL_MS, intervalMs.longValue());
        }

        String notificationTitle = call.getString("notificationTitle");
        if (notificationTitle != null) {
            intent.putExtra(DriverLocationForegroundService.EXTRA_NOTIFICATION_TITLE, notificationTitle);
        }

        String notificationBody = call.getString("notificationBody");
        if (notificationBody != null) {
            intent.putExtra(DriverLocationForegroundService.EXTRA_NOTIFICATION_BODY, notificationBody);
        }
    }
}
