package com.mesafy.repartidor.biometric;

import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;

import org.json.JSONObject;

import java.nio.charset.StandardCharsets;
import java.security.KeyStore;

import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/**
 * Bóveda cifrada con AndroidKeyStore (AES-256-GCM) para almacenar credenciales
 * protegidas por BiometricPrompt sin exponer texto plano en disco.
 */
public final class BiometricVault {
    private static final String KEYSTORE_PROVIDER = "AndroidKeyStore";
    private static final String KEY_ALIAS = "mesafy_biometric_vault_aes_key";
    private static final String PREFS_NAME = "mesafy_biometric_vault_prefs";
    private static final String KEY_CIPHERTEXT = "payload_ct";
    private static final String KEY_IV = "payload_iv";
    private static final String KEY_EMAIL_HINT = "email_hint";
    private static final int GCM_TAG_BITS = 128;

    private final SharedPreferences prefs;

    public BiometricVault(Context context) {
        this.prefs = context.getApplicationContext().getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
    }

    public boolean hasCredentials() {
        return prefs.contains(KEY_CIPHERTEXT) && prefs.contains(KEY_IV);
    }

    public String getEmailHint() {
        return prefs.getString(KEY_EMAIL_HINT, "");
    }

    public void save(String email, String password, String tenantSlug) throws Exception {
        JSONObject json = new JSONObject();
        json.put("email", email);
        json.put("password", password);
        json.put("tenantSlug", tenantSlug != null ? tenantSlug : "");

        SecretKey key = getOrCreateSecretKey();
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.ENCRYPT_MODE, key);

        byte[] iv = cipher.getIV();
        byte[] encrypted = cipher.doFinal(json.toString().getBytes(StandardCharsets.UTF_8));

        prefs.edit()
            .putString(KEY_CIPHERTEXT, Base64.encodeToString(encrypted, Base64.NO_WRAP))
            .putString(KEY_IV, Base64.encodeToString(iv, Base64.NO_WRAP))
            .putString(KEY_EMAIL_HINT, email)
            .apply();
    }

    public JSONObject load() throws Exception {
        String ctB64 = prefs.getString(KEY_CIPHERTEXT, null);
        String ivB64 = prefs.getString(KEY_IV, null);
        if (ctB64 == null || ivB64 == null) {
            return null;
        }

        byte[] encrypted = Base64.decode(ctB64, Base64.NO_WRAP);
        byte[] iv = Base64.decode(ivB64, Base64.NO_WRAP);

        SecretKey key = getOrCreateSecretKey();
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.DECRYPT_MODE, key, new GCMParameterSpec(GCM_TAG_BITS, iv));

        byte[] plainBytes = cipher.doFinal(encrypted);
        return new JSONObject(new String(plainBytes, StandardCharsets.UTF_8));
    }

    public void clear() {
        prefs.edit().clear().apply();
    }

    private SecretKey getOrCreateSecretKey() throws Exception {
        KeyStore keyStore = KeyStore.getInstance(KEYSTORE_PROVIDER);
        keyStore.load(null);

        if (keyStore.containsAlias(KEY_ALIAS)) {
            KeyStore.SecretKeyEntry entry = (KeyStore.SecretKeyEntry) keyStore.getEntry(KEY_ALIAS, null);
            if (entry != null) {
                return entry.getSecretKey();
            }
        }

        KeyGenerator keyGenerator = KeyGenerator.getInstance(
            KeyProperties.KEY_ALGORITHM_AES,
            KEYSTORE_PROVIDER
        );
        KeyGenParameterSpec spec = new KeyGenParameterSpec.Builder(
            KEY_ALIAS,
            KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT
        )
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setKeySize(256)
            .build();

        keyGenerator.init(spec);
        return keyGenerator.generateKey();
    }
}
