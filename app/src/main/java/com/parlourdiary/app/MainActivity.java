package com.parlourdiary.app;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.webkit.WebResourceRequest;
import android.widget.Toast;
import android.window.OnBackInvokedDispatcher;

import com.google.mlkit.vision.barcode.common.Barcode;
import com.google.mlkit.vision.codescanner.GmsBarcodeScanner;
import com.google.mlkit.vision.codescanner.GmsBarcodeScannerOptions;
import com.google.mlkit.vision.codescanner.GmsBarcodeScanning;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.Arrays;
import java.util.Date;
import java.util.Locale;

/**
 * Hosts the Parlour Diary UI (HTML/JS in assets/www) in a WebView and gives it
 * native powers through the "Android" JavaScript bridge: safe storage on the
 * phone, daily snapshots, saving/sharing files and opening WhatsApp.
 */
public class MainActivity extends Activity {

    private static final int REQ_SAVE_FILE = 101;
    private static final int REQ_OPEN_FILE = 102;
    private static final int REQ_NOTIFY = 201;
    private static final int SNAPSHOTS_TO_KEEP = 30;

    private WebView web;
    private String pendingSaveContent;
    private String launchTarget = "";

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        web = new WebView(this);
        setContentView(web);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(true);
        s.setTextZoom(100);

        web.addJavascriptInterface(new Bridge(), "Android");
        web.setWebChromeClient(new WebChromeClient());
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
                Uri u = req.getUrl();
                if ("file".equals(u.getScheme())) return false;
                openExternal(u.toString());
                return true;
            }
        });
        readLaunchTarget(getIntent());
        Notifier.ensureChannel(this);
        web.loadUrl("file:///android_asset/www/index.html");

        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                    OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::handleBack);
        }
    }

    /** A tap on a notification opens the app on a given screen (e.g. Products). */
    private void readLaunchTarget(Intent i) {
        String t = i == null ? null : i.getStringExtra(Notifier.EXTRA_OPEN);
        if (t != null) launchTarget = t;
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        readLaunchTarget(intent);
        if (!launchTarget.isEmpty()) {
            String t = launchTarget;
            launchTarget = "";
            callJs("openScreen", t, null);
        }
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(requestCode, permissions, results);
        if (requestCode == REQ_NOTIFY) callJs("onNative", "notifPerm", Notifier.allowed(this) ? "granted" : "denied");
    }

    @SuppressWarnings("deprecation")
    @Override
    public void onBackPressed() {
        handleBack();
    }

    /** Ask the web UI to handle Back (close a dialog / go to Home); exit if it didn't. */
    private void handleBack() {
        web.evaluateJavascript("(window.appBack && window.appBack()) ? 'y' : 'n'", v -> {
            if (v == null || !v.contains("y")) finish();
        });
    }

    @Override
    protected void onPause() {
        super.onPause();
        // Make sure anything typed is flushed to storage when the app goes to background.
        if (web != null) web.evaluateJavascript("window.flushSave && window.flushSave()", null);
    }

    // ---------------------------------------------------------------- storage

    private File dataFile() { return new File(getFilesDir(), "data.json"); }

    private File snapshotDir() {
        File d = new File(getFilesDir(), "snapshots");
        if (!d.exists()) d.mkdirs();
        return d;
    }

    private static String readAll(InputStream in) throws Exception {
        ByteArrayOutputStream bos = new ByteArrayOutputStream();
        byte[] buf = new byte[16384];
        int n;
        while ((n = in.read(buf)) > 0) bos.write(buf, 0, n);
        in.close();
        return bos.toString("UTF-8");
    }

    private static void writeAtomic(File f, String text) throws Exception {
        File tmp = new File(f.getParentFile(), f.getName() + ".tmp");
        try (FileOutputStream out = new FileOutputStream(tmp)) {
            out.write(text.getBytes(StandardCharsets.UTF_8));
            out.getFD().sync();
        }
        if (!tmp.renameTo(f)) {
            // renameTo can fail if target exists on some file systems
            f.delete();
            if (!tmp.renameTo(f)) throw new Exception("rename failed");
        }
    }

    /** One snapshot per day, keep the last 30 days. Protects against mistakes and corruption. */
    private void snapshot(String json) {
        try {
            String day = new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date());
            writeAtomic(new File(snapshotDir(), "diary-" + day + ".json"), json);
            File[] all = snapshotDir().listFiles((d, n) -> n.startsWith("diary-") && n.endsWith(".json"));
            if (all != null && all.length > SNAPSHOTS_TO_KEEP) {
                Arrays.sort(all, (a, b) -> a.getName().compareTo(b.getName()));
                for (int i = 0; i < all.length - SNAPSHOTS_TO_KEEP; i++) all[i].delete();
            }
        } catch (Exception ignored) { }
    }

    private void callJs(String fn, String arg1, String arg2) {
        String js = "window." + fn + " && window." + fn + "("
                + JSONObject.quote(arg1) + "," + JSONObject.quote(arg2 == null ? "" : arg2) + ")";
        runOnUiThread(() -> web.evaluateJavascript(js, null));
    }

    private void openExternal(String url) {
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)));
        } catch (ActivityNotFoundException e) {
            Toast.makeText(this, "No app found to open this", Toast.LENGTH_SHORT).show();
        }
    }

    // ---------------------------------------------------------------- file pickers

    @SuppressWarnings("deprecation")
    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        Uri uri = (resultCode == RESULT_OK && data != null) ? data.getData() : null;

        if (requestCode == REQ_SAVE_FILE) {
            String content = pendingSaveContent;
            pendingSaveContent = null;
            if (uri == null || content == null) { callJs("onNative", "saveFile", "cancel"); return; }
            try (OutputStream out = getContentResolver().openOutputStream(uri, "wt")) {
                out.write(content.getBytes(StandardCharsets.UTF_8));
                callJs("onNative", "saveFile", "ok");
            } catch (Exception e) {
                callJs("onNative", "saveFile", "error");
            }
        } else if (requestCode == REQ_OPEN_FILE) {
            if (uri == null) { callJs("onNative", "openFile", ""); return; }
            try (InputStream in = getContentResolver().openInputStream(uri)) {
                callJs("onNative", "openFile", readAll(in));
            } catch (Exception e) {
                callJs("onNative", "openFile", "");
            }
        }
    }

    // ---------------------------------------------------------------- bridge

    private class Bridge {

        @JavascriptInterface
        public String load() {
            try {
                File f = dataFile();
                if (!f.exists()) return "";
                return readAll(new FileInputStream(f));
            } catch (Exception e) {
                return "";
            }
        }

        @JavascriptInterface
        public boolean save(String json) {
            try {
                writeAtomic(dataFile(), json);
                snapshot(json);
                return true;
            } catch (Exception e) {
                return false;
            }
        }

        /** Daily automatic snapshots stored on the phone (newest first). */
        @JavascriptInterface
        public String listSnapshots() {
            JSONArray arr = new JSONArray();
            File[] all = snapshotDir().listFiles((d, n) -> n.endsWith(".json"));
            if (all != null) {
                Arrays.sort(all, (a, b) -> b.getName().compareTo(a.getName()));
                for (File f : all) arr.put(f.getName());
            }
            return arr.toString();
        }

        @JavascriptInterface
        public String readSnapshot(String name) {
            try {
                File f = new File(snapshotDir(), new File(name).getName());
                return readAll(new FileInputStream(f));
            } catch (Exception e) {
                return "";
            }
        }

        /** Let the user pick where to save (Downloads, Google Drive...). */
        @JavascriptInterface
        public void saveFile(String name, String mime, String content) {
            runOnUiThread(() -> {
                pendingSaveContent = content;
                Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);
                i.setType(mime);
                i.putExtra(Intent.EXTRA_TITLE, name);
                try {
                    startActivityForResult(i, REQ_SAVE_FILE);
                } catch (ActivityNotFoundException e) {
                    callJs("onNative", "saveFile", "error");
                }
            });
        }

        /** Share a file through WhatsApp, Gmail, Drive etc. */
        @JavascriptInterface
        public void shareFile(String name, String mime, String content, String message) {
            runOnUiThread(() -> {
                try {
                    File dir = new File(getFilesDir(), "share");
                    if (!dir.exists()) dir.mkdirs();
                    File[] old = dir.listFiles();
                    if (old != null) for (File o : old) o.delete();
                    String safe = new File(name).getName();
                    writeAtomic(new File(dir, safe), content);
                    Uri uri = Uri.parse("content://com.parlourdiary.app.share/" + Uri.encode(safe));
                    Intent send = new Intent(Intent.ACTION_SEND);
                    send.setType(mime);
                    send.putExtra(Intent.EXTRA_STREAM, uri);
                    if (message != null && !message.isEmpty()) send.putExtra(Intent.EXTRA_TEXT, message);
                    send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    startActivity(Intent.createChooser(send, "Share"));
                } catch (Exception e) {
                    Toast.makeText(MainActivity.this, "Could not share file", Toast.LENGTH_SHORT).show();
                }
            });
        }

        @JavascriptInterface
        public void openFile() {
            runOnUiThread(() -> {
                Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);
                i.setType("*/*");
                try {
                    startActivityForResult(i, REQ_OPEN_FILE);
                } catch (ActivityNotFoundException e) {
                    callJs("onNative", "openFile", "");
                }
            });
        }

        /**
         * Opens Google's barcode scanner (no camera permission needed).
         * Result goes to window.onNative('scan', value): value is the code, "" if cancelled,
         * or "!error" if scanning isn't available on this phone.
         */
        @JavascriptInterface
        public void scanBarcode() {
            runOnUiThread(() -> {
                try {
                    GmsBarcodeScannerOptions opts = new GmsBarcodeScannerOptions.Builder()
                            .setBarcodeFormats(Barcode.FORMAT_ALL_FORMATS)
                            .enableAutoZoom()
                            .build();
                    GmsBarcodeScanner scanner = GmsBarcodeScanning.getClient(MainActivity.this, opts);
                    scanner.startScan()
                            .addOnSuccessListener(b -> {
                                String v = b.getRawValue();
                                callJs("onNative", "scan", v == null ? "" : v.trim());
                            })
                            .addOnCanceledListener(() -> callJs("onNative", "scan", ""))
                            .addOnFailureListener(e -> callJs("onNative", "scan", "!error"));
                } catch (Exception e) {
                    callJs("onNative", "scan", "!error");
                }
            });
        }

        /** Screen requested by a notification tap at launch ("" if none). Cleared after reading. */
        @JavascriptInterface
        public String getLaunchTarget() {
            String t = launchTarget;
            launchTarget = "";
            return t;
        }

        @JavascriptInterface
        public boolean notificationsAllowed() {
            return Notifier.allowed(MainActivity.this);
        }

        /** Asks for notification permission (Android 13+). Result: onNative('notifPerm', 'granted'|'denied'). */
        @JavascriptInterface
        public void requestNotificationPermission() {
            runOnUiThread(() -> {
                if (Build.VERSION.SDK_INT >= 33 && !Notifier.allowed(MainActivity.this)) {
                    requestPermissions(new String[]{android.Manifest.permission.POST_NOTIFICATIONS}, REQ_NOTIFY);
                } else {
                    callJs("onNative", "notifPerm", Notifier.allowed(MainActivity.this) ? "granted" : "denied");
                }
            });
        }

        /** Opens this app's notification settings, for when permission was refused earlier. */
        @JavascriptInterface
        public void openNotificationSettings() {
            runOnUiThread(() -> {
                try {
                    Intent i;
                    if (Build.VERSION.SDK_INT >= 26) {
                        i = new Intent(android.provider.Settings.ACTION_APP_NOTIFICATION_SETTINGS)
                                .putExtra(android.provider.Settings.EXTRA_APP_PACKAGE, getPackageName());
                    } else {
                        i = new Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                                Uri.parse("package:" + getPackageName()));
                    }
                    startActivity(i);
                } catch (Exception e) {
                    Toast.makeText(MainActivity.this, "Open phone Settings → Apps → Parlour Diary → Notifications", Toast.LENGTH_LONG).show();
                }
            });
        }

        /** Shows a low-stock notification right now. */
        @JavascriptInterface
        public void notify(int id, String title, String text) {
            Notifier.post(MainActivity.this, id, title, text, null);
        }

        /** Turns the once-a-day morning stock check on/off and sets its hour (0-23). */
        @JavascriptInterface
        public void setDailyCheck(boolean enabled, int hour) {
            Notifier.saveSchedule(MainActivity.this, enabled, hour);
        }

        /** WhatsApp links (https://wa.me/...), phone calls (tel:) etc. */
        @JavascriptInterface
        public void openUrl(String url) {
            runOnUiThread(() -> openExternal(url));
        }

        @JavascriptInterface
        public void toast(String msg) {
            runOnUiThread(() -> Toast.makeText(MainActivity.this, msg, Toast.LENGTH_SHORT).show());
        }

        @JavascriptInterface
        public void exitApp() {
            runOnUiThread(MainActivity.this::finish);
        }
    }
}
