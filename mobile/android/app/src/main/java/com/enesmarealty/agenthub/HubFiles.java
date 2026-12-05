package com.enesmarealty.agenthub;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.net.Uri;
import android.provider.MediaStore;
import android.util.Log;
import androidx.activity.result.ActivityResult;
import androidx.activity.result.ActivityResultLauncher;
import androidx.appcompat.app.AlertDialog;
import androidx.core.content.ContextCompat;
import androidx.core.content.FileProvider;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.InputStream;

public final class HubFiles {
    private final MainActivity activity;
    private final HubShell shell;
    private final ActivityResultLauncher<Intent> cameraLauncher;
    private final ActivityResultLauncher<Intent> pickLauncher;
    private Uri cameraUri;

    HubFiles(MainActivity activity, HubShell shell, ActivityResultLauncher<Intent> cameraLauncher, ActivityResultLauncher<Intent> pickLauncher) {
        this.activity = activity;
        this.shell = shell;
        this.cameraLauncher = cameraLauncher;
        this.pickLauncher = pickLauncher;
    }

    void pick() {
        new AlertDialog.Builder(activity)
            .setTitle("Photo")
            .setItems(new CharSequence[] { "Camera", "Photos", "Files" }, (dialog, which) -> {
                if (which == 0) camera();
                else choose(which == 1);
            })
            .setNegativeButton("Cancel", null)
            .show();
    }

    private void camera() {
        if (ContextCompat.checkSelfPermission(activity, Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) {
            activity.requestPermissions(new String[] { Manifest.permission.CAMERA }, HubShell.REQ_CAMERA);
            return;
        }
        try {
            File dir = new File(activity.getCacheDir(), "photos");
            if (!dir.isDirectory() && !dir.mkdirs()) return;
            File file = new File(dir, "photo.jpg");
            cameraUri = FileProvider.getUriForFile(activity, activity.getPackageName() + ".fileprovider", file);
            Intent intent = new Intent(MediaStore.ACTION_IMAGE_CAPTURE);
            intent.putExtra(MediaStore.EXTRA_OUTPUT, cameraUri);
            intent.addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION | Intent.FLAG_GRANT_READ_URI_PERMISSION);
            cameraLauncher.launch(intent);
        } catch (Exception e) {
            Log.w("ENESMA", "camera unavailable");
        }
    }

    void onCameraPermission(int[] results) {
        if (results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED) camera();
    }

    private void choose(boolean photos) {
        Intent intent = new Intent(Intent.ACTION_GET_CONTENT);
        intent.setType("image/*");
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        try {
            pickLauncher.launch(intent);
        } catch (Exception e) {
            Log.w("ENESMA", "picker unavailable");
        }
    }

    void onCamera(ActivityResult result) {
        if (result.getResultCode() != Activity.RESULT_OK || cameraUri == null) return;
        deliver(cameraUri);
    }

    void onPick(ActivityResult result) {
        if (result.getResultCode() != Activity.RESULT_OK || result.getData() == null) return;
        Uri uri = result.getData().getData();
        if (uri != null) deliver(uri);
    }

    private void deliver(Uri uri) {
        try (InputStream in = activity.getContentResolver().openInputStream(uri)) {
            if (in == null) return;
            byte[] raw = read(in);
            BitmapFactory.Options bounds = new BitmapFactory.Options();
            bounds.inJustDecodeBounds = true;
            BitmapFactory.decodeByteArray(raw, 0, raw.length, bounds);
            int sample = 1;
            while (bounds.outWidth / sample > 1600 || bounds.outHeight / sample > 1600) sample *= 2;
            BitmapFactory.Options opts = new BitmapFactory.Options();
            opts.inSampleSize = sample;
            Bitmap bitmap = BitmapFactory.decodeByteArray(raw, 0, raw.length, opts);
            if (bitmap == null) return;
            ByteArrayOutputStream jpeg = new ByteArrayOutputStream();
            bitmap.compress(Bitmap.CompressFormat.JPEG, 82, jpeg);
            bitmap.recycle();
            shell.deliverImage(jpeg.toByteArray());
        } catch (Exception e) {
            Log.w("ENESMA", "photo unreadable");
        }
    }

    private static byte[] read(InputStream in) throws Exception {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buf = new byte[8192];
        int n;
        while ((n = in.read(buf)) >= 0) out.write(buf, 0, n);
        return out.toByteArray();
    }
}
