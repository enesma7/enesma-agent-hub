package com.enesmarealty.agenthub;

import android.Manifest;
import android.app.Activity;
import android.content.pm.PackageManager;
import android.os.Build;
import android.util.Log;
import androidx.core.content.ContextCompat;

/**
 * Push stays off until google-services.json is added and ENABLED is set.
 * The permission and the on-device token slot are already in place.
 */
public final class HubPush {
    public static final boolean ENABLED = false;

    private HubPush() {}

    public static void start(Activity activity) {
        if (!ENABLED) {
            Log.i("ENESMA", "push disabled");
            return;
        }
        if (Build.VERSION.SDK_INT >= 33
            && ContextCompat.checkSelfPermission(activity, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            activity.requestPermissions(new String[] { Manifest.permission.POST_NOTIFICATIONS }, 9102);
        }
        Log.i("ENESMA", "push permission requested");
    }
}
