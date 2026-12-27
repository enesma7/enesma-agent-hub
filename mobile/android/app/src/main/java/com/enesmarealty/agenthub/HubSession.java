package com.enesmarealty.agenthub;

import android.content.Context;
import android.content.SharedPreferences;
import android.util.Log;
import androidx.security.crypto.EncryptedSharedPreferences;
import androidx.security.crypto.MasterKey;

/** Session token in the Android keystore. The value is never logged. */
public final class HubSession {
    private static final String FILE = "enesma_session";
    private static final String KEY = "token";
    private static final String DEVICE = "device";
    private final SharedPreferences prefs;

    public HubSession(Context context) {
        SharedPreferences stored = null;
        try {
            MasterKey masterKey = new MasterKey.Builder(context).setKeyScheme(MasterKey.KeyScheme.AES256_GCM).build();
            stored = EncryptedSharedPreferences.create(
                context,
                FILE,
                masterKey,
                EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
                EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM
            );
        } catch (Exception e) {
            Log.w("ENESMA", "session store unavailable");
        }
        prefs = stored;
    }

    public String read() {
        if (prefs == null) return "";
        String token = prefs.getString(KEY, "");
        return token == null ? "" : token;
    }

    public void save(String token) {
        if (prefs == null || token == null || token.isEmpty()) return;
        prefs.edit().putString(KEY, token).apply();
        Log.i("ENESMA", "session saved");
    }

    public void clear() {
        if (prefs == null) return;
        prefs.edit().remove(KEY).apply();
        Log.i("ENESMA", "session cleared");
    }

    public String readDevice() {
        if (prefs == null) return "";
        String token = prefs.getString(DEVICE, "");
        return token == null ? "" : token;
    }

    public void saveDevice(String token) {
        if (prefs == null || token == null || token.isEmpty()) return;
        prefs.edit().putString(DEVICE, token).apply();
        Log.i("ENESMA", "device saved");
    }
}
