package com.mesafy.repartidor.location;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ServiceInfo;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.os.Build;
import android.os.Bundle;
import android.os.IBinder;
import android.util.Log;

import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.core.app.ActivityCompat;
import androidx.core.app.NotificationCompat;

import com.mesafy.repartidor.MainActivity;

import org.json.JSONObject;

import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * Servicio en primer plano (Foreground Service) para transmisión continua de
 * telemetría GPS del repartidor incluso cuando la app está en segundo plano,
 * la pantalla está apagada o el repartidor navega en Waze / Google Maps.
 */
public class DriverLocationForegroundService extends Service {
    private static final String TAG = "MesafyDriverGPS";
    private static final String CHANNEL_ID = "mesafy_driver_tracking";
    private static final int NOTIFICATION_ID = 41001;

    public static final String ACTION_START = "com.mesafy.repartidor.location.ACTION_START";
    public static final String ACTION_UPDATE_SESSION = "com.mesafy.repartidor.location.ACTION_UPDATE_SESSION";
    public static final String ACTION_STOP = "com.mesafy.repartidor.location.ACTION_STOP";

    public static final String EXTRA_API_BASE_URL = "apiBaseUrl";
    public static final String EXTRA_ACCESS_TOKEN = "accessToken";
    public static final String EXTRA_TENANT_SLUG = "tenantSlug";
    public static final String EXTRA_DRIVER_ID = "driverId";
    public static final String EXTRA_ORDER_ID = "orderId";
    public static final String EXTRA_INTERVAL_MS = "intervalMs";
    public static final String EXTRA_NOTIFICATION_TITLE = "notificationTitle";
    public static final String EXTRA_NOTIFICATION_BODY = "notificationBody";

    private static final AtomicBoolean RUNNING = new AtomicBoolean(false);

    private LocationManager locationManager;
    private ExecutorService networkExecutor;

    private volatile String apiBaseUrl = "";
    private volatile String accessToken = "";
    private volatile String tenantSlug = "";
    private volatile String driverId = "";
    private volatile String orderId = "";
    private volatile long intervalMs = 4000L;
    private volatile long lastDispatchMs = 0L;

    public static boolean isRunning() {
        return RUNNING.get();
    }

    private final LocationListener locationListener = new LocationListener() {
        @Override
        public void onLocationChanged(@NonNull Location location) {
            handleLocation(location);
        }

        @Override
        public void onStatusChanged(String provider, int status, Bundle extras) {
            // Requerido para compatibilidad con niveles de API anteriores
        }

        @Override
        public void onProviderEnabled(@NonNull String provider) {
            // Sin acción adicional
        }

        @Override
        public void onProviderDisabled(@NonNull String provider) {
            // Sin acción adicional
        }
    };

    @Override
    public void onCreate() {
        super.onCreate();
        locationManager = (LocationManager) getSystemService(Context.LOCATION_SERVICE);
        networkExecutor = Executors.newSingleThreadExecutor();
        ensureNotificationChannel();
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent == null) {
            return START_NOT_STICKY;
        }

        String action = intent.getAction();
        if (ACTION_STOP.equals(action)) {
            stopTrackingAndSelf();
            return START_NOT_STICKY;
        }

        applySessionExtras(intent);

        if (ACTION_UPDATE_SESSION.equals(action)) {
            return RUNNING.get() ? START_STICKY : START_NOT_STICKY;
        }

        String title = intent.getStringExtra(EXTRA_NOTIFICATION_TITLE);
        if (title == null || title.trim().isEmpty()) {
            title = "Reparto en curso";
        }
        String body = intent.getStringExtra(EXTRA_NOTIFICATION_BODY);
        if (body == null || body.trim().isEmpty()) {
            body = "Compartiendo ubicación en vivo con el cliente.";
        }

        Notification notification = buildNotification(title, body);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(
                NOTIFICATION_ID,
                notification,
                ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION
            );
        } else {
            startForeground(NOTIFICATION_ID, notification);
        }

        RUNNING.set(true);
        startLocationUpdates();

        return START_STICKY;
    }

    private void applySessionExtras(Intent intent) {
        String url = intent.getStringExtra(EXTRA_API_BASE_URL);
        if (url != null && !url.trim().isEmpty()) {
            apiBaseUrl = url.trim().replaceAll("/+$", "");
        }

        String token = intent.getStringExtra(EXTRA_ACCESS_TOKEN);
        if (token != null) {
            accessToken = token.trim();
        }

        String slug = intent.getStringExtra(EXTRA_TENANT_SLUG);
        if (slug != null) {
            tenantSlug = slug.trim();
        }

        String dId = intent.getStringExtra(EXTRA_DRIVER_ID);
        if (dId != null && !dId.trim().isEmpty()) {
            driverId = dId.trim();
        }

        String oId = intent.getStringExtra(EXTRA_ORDER_ID);
        if (oId != null && !oId.trim().isEmpty()) {
            orderId = oId.trim();
        }

        long requestedInterval = intent.getLongExtra(EXTRA_INTERVAL_MS, -1L);
        if (requestedInterval >= 2000L) {
            intervalMs = requestedInterval;
        }
    }

    private void startLocationUpdates() {
        if (locationManager == null) {
            return;
        }

        boolean hasFine = ActivityCompat.checkSelfPermission(
            this,
            Manifest.permission.ACCESS_FINE_LOCATION
        ) == PackageManager.PERMISSION_GRANTED;
        boolean hasCoarse = ActivityCompat.checkSelfPermission(
            this,
            Manifest.permission.ACCESS_COARSE_LOCATION
        ) == PackageManager.PERMISSION_GRANTED;

        if (!hasFine && !hasCoarse) {
            Log.w(TAG, "Permisos de ubicación no concedidos; deteniendo servicio.");
            stopTrackingAndSelf();
            return;
        }

        try {
            locationManager.removeUpdates(locationListener);
        } catch (Exception ignored) {
            // Ignorar si no había suscripciones previas
        }

        try {
            if (hasFine && locationManager.isProviderEnabled(LocationManager.GPS_PROVIDER)) {
                locationManager.requestLocationUpdates(
                    LocationManager.GPS_PROVIDER,
                    intervalMs,
                    3f,
                    locationListener
                );
                Location lastGps = locationManager.getLastKnownLocation(LocationManager.GPS_PROVIDER);
                if (lastGps != null) {
                    handleLocation(lastGps);
                }
            }
            if (locationManager.isProviderEnabled(LocationManager.NETWORK_PROVIDER)) {
                locationManager.requestLocationUpdates(
                    LocationManager.NETWORK_PROVIDER,
                    Math.max(intervalMs, 5000L),
                    10f,
                    locationListener
                );
            }
        } catch (SecurityException ex) {
            Log.e(TAG, "Error de seguridad iniciando actualizaciones GPS", ex);
            stopTrackingAndSelf();
        }
    }

    private void handleLocation(@NonNull Location location) {
        double lat = location.getLatitude();
        double lng = location.getLongitude();
        Double heading = location.hasBearing() ? (double) location.getBearing() : null;
        long now = System.currentTimeMillis();

        BackgroundLocationPlugin.emitLocationToWeb(lat, lng, heading, now);

        if (now - lastDispatchMs < Math.max(2000L, intervalMs - 500L)) {
            return;
        }
        lastDispatchMs = now;

        final String targetApi = apiBaseUrl;
        final String targetToken = accessToken;
        final String targetSlug = tenantSlug;
        final String targetDriverId = driverId;
        final String targetOrderId = orderId;

        if (targetApi.isEmpty() || targetToken.isEmpty() || targetDriverId.isEmpty() || targetOrderId.isEmpty()) {
            return;
        }

        networkExecutor.execute(() -> postLocationToBackend(
            targetApi,
            targetToken,
            targetSlug,
            targetDriverId,
            targetOrderId,
            lat,
            lng,
            heading
        ));
    }

    private void postLocationToBackend(
        String baseUrl,
        String token,
        String slug,
        String dId,
        String oId,
        double lat,
        double lng,
        @Nullable Double heading
    ) {
        HttpURLConnection conn = null;
        try {
            URL url = new URL(baseUrl + "/api/tracking/driver-location");
            conn = (HttpURLConnection) url.openConnection();
            conn.setRequestMethod("POST");
            conn.setConnectTimeout(8000);
            conn.setReadTimeout(8000);
            conn.setDoOutput(true);
            conn.setRequestProperty("Content-Type", "application/json; charset=UTF-8");
            conn.setRequestProperty("Authorization", "Bearer " + token);
            if (slug != null && !slug.isEmpty()) {
                conn.setRequestProperty("X-Tenant-Slug", slug);
            }

            JSONObject body = new JSONObject();
            body.put("driverId", dId);
            body.put("orderId", oId);
            body.put("latitude", lat);
            body.put("longitude", lng);
            if (heading != null && heading >= 0.0 && heading <= 360.0) {
                body.put("heading", heading);
            }

            byte[] payload = body.toString().getBytes(StandardCharsets.UTF_8);
            try (OutputStream os = conn.getOutputStream()) {
                os.write(payload);
            }

            int status = conn.getResponseCode();
            if (status >= 200 && status < 300) {
                BackgroundLocationPlugin.emitSyncSuccessToWeb(System.currentTimeMillis());
            } else {
                Log.w(TAG, "IngestDriverLocation respondió HTTP " + status);
            }
        } catch (Exception ex) {
            Log.w(TAG, "Error enviando telemetría GPS al backend: " + ex.getMessage());
        } finally {
            if (conn != null) {
                conn.disconnect();
            }
        }
    }

    private void stopTrackingAndSelf() {
        RUNNING.set(false);
        if (locationManager != null) {
            try {
                locationManager.removeUpdates(locationListener);
            } catch (Exception ignored) {
                // Ignorar
            }
        }
        stopForeground(STOP_FOREGROUND_REMOVE);
        stopSelf();
    }

    private void ensureNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel channel = new NotificationChannel(
                CHANNEL_ID,
                "Seguimiento de entregas",
                NotificationManager.IMPORTANCE_LOW
            );
            channel.setDescription("Mantiene activa la ubicación del repartidor mientras realiza una entrega.");
            NotificationManager manager = getSystemService(NotificationManager.class);
            if (manager != null) {
                manager.createNotificationChannel(channel);
            }
        }
    }

    private Notification buildNotification(String title, String body) {
        Intent launchIntent = new Intent(this, MainActivity.class);
        launchIntent.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        int pendingFlags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            pendingFlags |= PendingIntent.FLAG_IMMUTABLE;
        }
        PendingIntent pendingIntent = PendingIntent.getActivity(this, 0, launchIntent, pendingFlags);

        return new NotificationCompat.Builder(this, CHANNEL_ID)
            .setContentTitle(title)
            .setContentText(body)
            .setSmallIcon(getApplicationInfo().icon)
            .setOngoing(true)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .setCategory(NotificationCompat.CATEGORY_NAVIGATION)
            .setContentIntent(pendingIntent)
            .build();
    }

    @Override
    public void onDestroy() {
        RUNNING.set(false);
        if (locationManager != null) {
            try {
                locationManager.removeUpdates(locationListener);
            } catch (Exception ignored) {
                // Ignorar
            }
        }
        if (networkExecutor != null) {
            networkExecutor.shutdownNow();
        }
        super.onDestroy();
    }

    @Nullable
    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
