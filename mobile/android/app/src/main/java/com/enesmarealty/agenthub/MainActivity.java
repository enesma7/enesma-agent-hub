package com.enesmarealty.agenthub;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import androidx.activity.EdgeToEdge;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.core.splashscreen.SplashScreen;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    private HubShell shell;
    private boolean ready;
    private BroadcastReceiver debugReceiver;
    private ActivityResultLauncher<Intent> cameraLauncher;
    private ActivityResultLauncher<Intent> pickLauncher;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        SplashScreen splash = SplashScreen.installSplashScreen(this);
        splash.setKeepOnScreenCondition(() -> !ready);
        cameraLauncher = registerForActivityResult(new ActivityResultContracts.StartActivityForResult(), result -> {
            if (shell != null) shell.files.onCamera(result);
        });
        pickLauncher = registerForActivityResult(new ActivityResultContracts.StartActivityForResult(), result -> {
            if (shell != null) shell.files.onPick(result);
        });
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        if (bridge == null || bridge.getWebView() == null) {
            ready = true;
            return;
        }
        shell = new HubShell(this, bridge, cameraLauncher, pickLauncher);
        shell.start();
        if (BuildConfig.DEBUG) registerDebug();
        new Handler(Looper.getMainLooper()).postDelayed(this::markReady, 8000);
    }

    void markReady() {
        ready = true;
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        if (requestCode == HubShell.REQ_CAMERA && shell != null) {
            shell.files.onCameraPermission(grantResults);
            return;
        }
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        if (shell != null) shell.consumeIntent(intent);
    }

    @Override
    public void onDestroy() {
        if (debugReceiver != null) {
            unregisterReceiver(debugReceiver);
            debugReceiver = null;
        }
        super.onDestroy();
    }

    private void registerDebug() {
        debugReceiver = new BroadcastReceiver() {
            @Override
            public void onReceive(Context context, Intent intent) {
                if (shell == null || intent == null) return;
                shell.debug(intent.getStringExtra("cmd"), intent.getStringExtra("extra"));
            }
        };
        IntentFilter filter = new IntentFilter("com.enesmarealty.agenthub.DEBUG");
        if (Build.VERSION.SDK_INT >= 33) registerReceiver(debugReceiver, filter, Context.RECEIVER_NOT_EXPORTED);
        else registerReceiver(debugReceiver, filter);
    }
}
