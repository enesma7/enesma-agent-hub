package com.enesmarealty.agenthub;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.res.ColorStateList;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.Uri;
import android.os.Build;
import android.os.SystemClock;
import android.util.Base64;
import android.util.Log;
import android.util.TypedValue;
import androidx.activity.result.ActivityResultLauncher;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;
import androidx.biometric.BiometricManager;
import androidx.biometric.BiometricPrompt;
import androidx.browser.customtabs.CustomTabsIntent;
import androidx.core.content.ContextCompat;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;
import com.getcapacitor.Bridge;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.Collections;
import java.util.concurrent.Executor;
import org.json.JSONObject;

public final class HubShell {
    static final int REQ_CAMERA = 9101;
    private static final int BLACK = Color.parseColor("#000007");
    private static final int GOLD = Color.parseColor("#EAD59E");
    private static final int GOLD_DIM = Color.parseColor("#D5BE87");
    private static final int MUTED = Color.parseColor("#9A9AA0");
    private static final int WHITE = Color.parseColor("#FBFBFB");

    private static final String[][] TABS = {
        { "home", "Home", "https://agent.enesmarealty.com/#/" },
        { "transactions", "Transactions", "https://app.enesmarealty.com/transactions/" },
        { "esign", "E-Sign", "https://app.enesmarealty.com/esign/" },
        { "calculators", "Calculators", "https://agent.enesmarealty.com/#/calculators" },
        { "profile", "Profile", "https://agent.enesmarealty.com/#/" }
    };

    private final MainActivity activity;
    private final Bridge bridge;
    private final HubSession session;
    private final WebView webView;
    private final String bridgeJs;
    final HubFiles files;

    private LinearLayout tabBar;
    private FrameLayout lockView;
    private FrameLayout offlineView;
    private final TextView[] labels = new TextView[TABS.length];
    private final ImageView[] icons = new ImageView[TABS.length];
    private String selected = "home";
    private boolean profileArmed;
    private boolean pendingProfile;
    private boolean unlocked;
    private boolean forceOffline;
    private String pendingUrl = HubLinks.HUB;
    private int statusTop;
    private int navBottom;
    private boolean bridgeInjected;
    private final long startedAt = SystemClock.uptimeMillis();

    HubShell(MainActivity activity, Bridge bridge, ActivityResultLauncher<Intent> cameraLauncher, ActivityResultLauncher<Intent> pickLauncher) {
        this.activity = activity;
        this.bridge = bridge;
        this.session = new HubSession(activity);
        this.webView = bridge.getWebView();
        this.files = new HubFiles(activity, this, cameraLauncher, pickLauncher);
        this.bridgeJs = readAsset("enesma_bridge.js");
    }

    @SuppressLint("SetJavaScriptEnabled")
    void start() {
        if (BuildConfig.DEBUG) {
            WebView.setWebContentsDebuggingEnabled(true);
            webView.setLayerType(View.LAYER_TYPE_SOFTWARE, null);
        }
        CookieManager.getInstance().setAcceptCookie(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(webView, true);
        webView.setBackgroundColor(BLACK);
        webView.addJavascriptInterface(new Js(), "EnesmaNative");
        bridge.setWebViewClient(new HubWebClient(bridge, this));
        webView.setDownloadListener((url, userAgent, contentDisposition, mime, length) -> {
            if ("inapp".equals(HubLinks.classify(url))) webView.loadUrl(HubLinks.preferHttps(url));
            else openExternal(url);
        });
        injectDocumentStart();
        buildChrome();
        watchNetwork();
        HubPush.start(activity);
        if (!consumeIntent(activity.getIntent())) begin();
    }

    boolean consumeIntent(Intent intent) {
        if (intent == null || intent.getData() == null) return false;
        Uri data = intent.getData();
        if (!"enesmahub".equals(data.getScheme())) return false;
        if ("oauth".equals(data.getHost())) {
            pendingUrl = HubLinks.oauthReturn(data);
            if (unlocked || session.read().isEmpty()) loadPending();
            else showLock();
            return true;
        }
        if (BuildConfig.DEBUG && "offline".equals(data.getHost())) {
            forceOffline = true;
            showOffline();
            return true;
        }
        if (BuildConfig.DEBUG && "online".equals(data.getHost())) {
            forceOffline = false;
            tryAgain();
            return true;
        }
        return false;
    }

    void debug(String cmd, String extra) {
        if (!BuildConfig.DEBUG || cmd == null) return;
        if ("offline".equals(cmd)) {
            forceOffline = true;
            showOffline();
        } else if ("online".equals(cmd)) {
            forceOffline = false;
            tryAgain();
        } else if ("signin".equals(cmd)) {
            webView.evaluateJavascript("(function(){var e=document.querySelector('#lu'),p=document.querySelector('#lp'),f=document.querySelector('#lf');if(!e||!p||!f)return 'no-form';e.value='not-an-agent@example.com';p.value='incorrect-password';if(f.requestSubmit)f.requestSubmit();else f.dispatchEvent(new Event('submit',{cancelable:true,bubbles:true}));return 'ok';})()", null);
        } else if ("eval".equals(cmd) && extra != null) {
            webView.evaluateJavascript(extra, null);
        } else if ("open".equals(cmd) && extra != null) {
            openUrl(extra);
        }
    }

    private void begin() {
        pendingUrl = HubLinks.HUB;
        if (!isOnline()) {
            showOffline();
            return;
        }
        if (!session.read().isEmpty()) showLock();
        else loadPending();
    }

    private void loadPending() {
        String token = session.read();
        String target = pendingUrl == null ? HubLinks.HUB : pendingUrl;
        restoreDeviceCookie(() -> {
            if (!token.isEmpty()) setSessionCookie(token, () -> webView.loadUrl(target));
            else webView.loadUrl(target);
        });
        syncTabs();
    }

    private void setSessionCookie(String token, Runnable then) {
        String value = "enesma_sso=" + Uri.encode(token) + "; Domain=.enesmarealty.com; Path=/; Secure; Max-Age=2592000; SameSite=Lax";
        CookieManager cookies = CookieManager.getInstance();
        cookies.setCookie("https://agent.enesmarealty.com", value, ok -> activity.runOnUiThread(() -> {
            cookies.flush();
            then.run();
        }));
    }

    private void clearSessionCookie() {
        CookieManager cookies = CookieManager.getInstance();
        cookies.setCookie("https://agent.enesmarealty.com", "enesma_sso=; Domain=.enesmarealty.com; Path=/; Max-Age=0");
        cookies.flush();
    }

    private void restoreDeviceCookie(Runnable then) {
        String token = session.readDevice();
        if (token.isEmpty()) {
            then.run();
            return;
        }
        String value = "enesma_dt=" + Uri.encode(token) + "; Domain=.enesmarealty.com; Path=/; Secure; Max-Age=7776000; SameSite=Lax";
        CookieManager cookies = CookieManager.getInstance();
        cookies.setCookie("https://agent.enesmarealty.com", value, ok -> activity.runOnUiThread(() -> {
            cookies.flush();
            then.run();
        }));
    }

    boolean takeover(String raw) {
        String kind = HubLinks.classify(raw);
        Log.i("ENESMA", "nav " + kind + " " + HubLinks.hostOf(raw));
        if ("ignore".equals(kind)) return false;
        if ("inapp".equals(kind)) {
            String next = HubLinks.preferHttps(raw);
            if (!next.equals(raw)) {
                webView.loadUrl(next);
                return true;
            }
            return false;
        }
        if ("oauth".equals(kind)) {
            openOAuth(raw);
            return true;
        }
        if ("scheme".equals(kind)) {
            consumeIntent(new Intent(Intent.ACTION_VIEW, Uri.parse(raw)));
            return true;
        }
        openExternal(raw);
        return true;
    }

    void openUrl(String raw) {
        if (takeover(raw)) return;
        String next = HubLinks.preferHttps(raw);
        String current = webView.getUrl() == null ? "" : webView.getUrl();
        if (isHub(current) && isHub(next) && next.contains("#")) {
            String frag = Uri.parse(next).getFragment();
            if (frag != null) {
                webView.evaluateJavascript("location.hash=" + JSONObject.quote("#" + frag), null);
                onPage(next);
                return;
            }
        }
        webView.loadUrl(next);
    }

    private boolean isHub(String url) {
        return url != null && url.contains("agent.enesmarealty.com");
    }

    void onPage(String url) {
        String tab = HubLinks.tabFor(url, profileArmed);
        if (tab != null) select(tab, false);
        if (url != null && url.contains("enesmarealty.com")) activity.markReady();
    }

    void onPageFinished(WebView view, String url) {
        onPage(url);
        applyTabInset();
        if (!bridgeInjected) {
            view.evaluateJavascript("window.__enesmaNative?1:0", value -> {
                if (!"1".equals(value)) view.evaluateJavascript(bridgeJs, null);
            });
        }
        if (pendingProfile && isHub(url)) {
            pendingProfile = false;
            view.evaluateJavascript("window.__enesmaOpenProfile && window.__enesmaOpenProfile()", null);
        }
    }

    private void openOAuth(String googleUrl) {
        String start = HubLinks.OAUTH_START + Uri.encode(googleUrl);
        try {
            CustomTabsIntent tabs = new CustomTabsIntent.Builder().setShowTitle(false).build();
            tabs.intent.addFlags(Intent.FLAG_ACTIVITY_NO_HISTORY);
            tabs.launchUrl(activity, Uri.parse(start));
            Log.i("ENESMA", "oauth custom tab");
        } catch (ActivityNotFoundException e) {
            try {
                activity.startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(start)));
            } catch (ActivityNotFoundException ignored) {
                Log.w("ENESMA", "oauth browser missing");
            }
        }
    }

    void openExternal(String raw) {
        Uri uri = Uri.parse(raw);
        String scheme = uri.getScheme() == null ? "" : uri.getScheme();
        try {
            if ("http".equals(scheme) || "https".equals(scheme)) {
                CustomTabsIntent tabs = new CustomTabsIntent.Builder().setShowTitle(true).build();
                tabs.launchUrl(activity, uri);
                Log.i("ENESMA", "external " + HubLinks.hostOf(raw));
                return;
            }
            activity.startActivity(new Intent(Intent.ACTION_VIEW, uri));
            Log.i("ENESMA", "system " + scheme);
        } catch (ActivityNotFoundException e) {
            Log.w("ENESMA", "no handler " + scheme);
        }
    }

    private void share(String title, String text, String url) {
        String body = text == null ? "" : text;
        if (url != null && !url.isEmpty()) body = body.isEmpty() ? url : body + "\n" + url;
        if (body.isEmpty() && (title == null || title.isEmpty())) return;
        Intent send = new Intent(Intent.ACTION_SEND);
        send.setType("text/plain");
        if (title != null && !title.isEmpty()) send.putExtra(Intent.EXTRA_SUBJECT, title);
        send.putExtra(Intent.EXTRA_TEXT, body.isEmpty() ? title : body);
        try {
            activity.startActivity(Intent.createChooser(send, "Share"));
        } catch (ActivityNotFoundException e) {
            Log.w("ENESMA", "share unavailable");
        }
    }

    void deliverImage(byte[] png) {
        if (png == null || png.length == 0) return;
        String b64 = Base64.encodeToString(png, Base64.NO_WRAP);
        String js = "window.__enesmaSetImage&&window.__enesmaSetImage('photo.png','image/png'," + JSONObject.quote(b64) + ")";
        webView.post(() -> webView.evaluateJavascript(js, null));
    }

    boolean isOnline() {
        if (forceOffline) return false;
        try {
            ConnectivityManager cm = (ConnectivityManager) activity.getSystemService(Activity.CONNECTIVITY_SERVICE);
            if (cm == null) return true;
            Network network = cm.getActiveNetwork();
            if (network == null) return false;
            NetworkCapabilities caps = cm.getNetworkCapabilities(network);
            return caps != null && caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET);
        } catch (SecurityException e) {
            return true;
        }
    }

    void showOffline() {
        activity.runOnUiThread(() -> {
            if (offlineView == null) return;
            lockView.setVisibility(View.GONE);
            tabsView().setVisibility(View.GONE);
            offlineView.setVisibility(View.VISIBLE);
            activity.markReady();
        });
    }

    private void tryAgain() {
        if (!isOnline()) return;
        offlineView.setVisibility(View.GONE);
        if (!unlocked && !session.read().isEmpty()) showLock();
        else {
            syncTabs();
            webView.reload();
        }
    }

    private void showLock() {
        lockView.setVisibility(View.VISIBLE);
        tabsView().setVisibility(View.GONE);
        offlineView.setVisibility(View.GONE);
        activity.markReady();
        promptBiometric();
    }

    private void promptBiometric() {
        int authenticators = Build.VERSION.SDK_INT >= 30
            ? BiometricManager.Authenticators.BIOMETRIC_STRONG | BiometricManager.Authenticators.DEVICE_CREDENTIAL
            : BiometricManager.Authenticators.BIOMETRIC_WEAK;
        BiometricManager manager = BiometricManager.from(activity);
        if (manager.canAuthenticate(authenticators) != BiometricManager.BIOMETRIC_SUCCESS) return;
        Executor executor = ContextCompat.getMainExecutor(activity);
        BiometricPrompt prompt = new BiometricPrompt(activity, executor, new BiometricPrompt.AuthenticationCallback() {
            @Override
            public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult result) {
                unlock();
            }
        });
        BiometricPrompt.PromptInfo.Builder info = new BiometricPrompt.PromptInfo.Builder().setTitle("ENESMA Agent Hub");
        if (Build.VERSION.SDK_INT >= 30) info.setAllowedAuthenticators(authenticators);
        else info.setNegativeButtonText("Cancel").setAllowedAuthenticators(authenticators);
        try {
            prompt.authenticate(info.build());
        } catch (Exception e) {
            Log.w("ENESMA", "biometric unavailable");
        }
    }

    private void unlock() {
        unlocked = true;
        lockView.setVisibility(View.GONE);
        loadPending();
    }

    private boolean signedIn() {
        return !session.read().isEmpty();
    }

    private void hideTabs() {
        tabsView().setVisibility(View.GONE);
        layoutChrome();
    }

    private void showTabs() {
        tabsView().setVisibility(View.VISIBLE);
        layoutChrome();
    }

    private void syncTabs() {
        boolean blocked = lockView.getVisibility() == View.VISIBLE || offlineView.getVisibility() == View.VISIBLE;
        if (signedIn() && !blocked) showTabs();
        else hideTabs();
    }

    private void watchNetwork() {
        ConnectivityManager cm = (ConnectivityManager) activity.getSystemService(Activity.CONNECTIVITY_SERVICE);
        if (cm == null) return;
        try {
            cm.registerDefaultNetworkCallback(new ConnectivityManager.NetworkCallback() {
                @Override
                public void onLost(Network network) {
                    if (SystemClock.uptimeMillis() - startedAt < 2500) return;
                    if (!isOnline()) showOffline();
                }
            });
        } catch (SecurityException e) {
            Log.w("ENESMA", "network callback unavailable");
        }
    }

    private void injectDocumentStart() {
        if (bridgeJs.isEmpty() || !WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) return;
        try {
            WebViewCompat.addDocumentStartJavaScript(webView, bridgeJs, Collections.singleton("*"));
            bridgeInjected = true;
        } catch (Exception e) {
            Log.w("ENESMA", "document start script skipped");
        }
    }

    private void buildChrome() {
        ViewGroup parent = (ViewGroup) webView.getParent();
        parent.setBackgroundColor(BLACK);
        tabBar = tabBar();
        lockView = cover(lockBody());
        offlineView = cover(offlineBody());
        parent.addView(tabsView(), barParams());
        parent.addView(lockView, match());
        parent.addView(offlineView, match());
        tabsView().setVisibility(View.GONE);
        lockView.setVisibility(View.GONE);
        offlineView.setVisibility(View.GONE);
        ViewCompat.setOnApplyWindowInsetsListener(parent, (v, insets) -> {
            WindowInsetsCompat window = insets;
            statusTop = window.getInsets(WindowInsetsCompat.Type.statusBars()).top;
            navBottom = window.getInsets(WindowInsetsCompat.Type.navigationBars()).bottom;
            layoutChrome();
            return insets;
        });
        ViewCompat.requestApplyInsets(parent);
    }

    private View tabsView() {
        return tabColumn != null ? tabColumn : tabBar;
    }

    private void layoutChrome() {
        int tab = dp(64) + navBottom;
        ViewGroup.MarginLayoutParams webLp = (ViewGroup.MarginLayoutParams) webView.getLayoutParams();
        webLp.topMargin = statusTop;
        webLp.bottomMargin = tabsView().getVisibility() == View.VISIBLE ? tab : 0;
        webView.setLayoutParams(webLp);
        ViewGroup.LayoutParams lp = tabsView().getLayoutParams();
        if (lp != null) {
            lp.height = tab;
            tabsView().setLayoutParams(lp);
        }
        tabBar.setPadding(0, 0, 0, navBottom);
        applyTabInset();
    }

    private void applyTabInset() {
        int css = 0;
        if (tabsView().getVisibility() == View.VISIBLE) {
            css = Math.round((dp(64) + navBottom) / activity.getResources().getDisplayMetrics().density);
        }
        webView.evaluateJavascript("document.documentElement.style.setProperty('--enesma-tab','" + css + "px')", null);
    }

    private LinearLayout tabBar() {
        LinearLayout bar = new LinearLayout(activity);
        bar.setOrientation(LinearLayout.HORIZONTAL);
        bar.setBackgroundColor(BLACK);
        bar.setGravity(Gravity.CENTER);
        View rule = new View(activity);
        GradientDrawable line = new GradientDrawable(GradientDrawable.Orientation.LEFT_RIGHT, new int[] { Color.parseColor("#EF0207"), GOLD, GOLD_DIM });
        rule.setBackground(line);
        LinearLayout column = new LinearLayout(activity);
        column.setOrientation(LinearLayout.VERTICAL);
        column.setBackgroundColor(BLACK);
        rule.setLayoutParams(new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(2)));
        column.addView(rule);
        bar.setLayoutParams(new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));
        column.addView(bar);
        for (int i = 0; i < TABS.length; i++) {
            final int index = i;
            LinearLayout item = new LinearLayout(activity);
            item.setOrientation(LinearLayout.VERTICAL);
            item.setGravity(Gravity.CENTER);
            item.setLayoutParams(new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.MATCH_PARENT, 1f));
            item.setPadding(0, dp(8), 0, dp(6));
            ImageView icon = new ImageView(activity);
            icon.setImageResource(iconFor(TABS[i][0]));
            LinearLayout.LayoutParams ip = new LinearLayout.LayoutParams(dp(24), dp(24));
            ip.gravity = Gravity.CENTER_HORIZONTAL;
            icon.setLayoutParams(ip);
            TextView label = new TextView(activity);
            label.setText(TABS[i][1]);
            label.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11);
            label.setGravity(Gravity.CENTER);
            label.setTypeface(Typeface.DEFAULT);
            item.addView(icon);
            item.addView(label);
            item.setOnClickListener(v -> openTab(TABS[index][0]));
            item.setContentDescription(TABS[i][1]);
            icons[i] = icon;
            labels[i] = label;
            bar.addView(item);
        }
        select("home", false);
        // column is the view we should insert. Stash it by replacing tabBar after return... 
        tabColumn = column;
        return bar;
    }

    private LinearLayout tabColumn;

    private ViewGroup.LayoutParams barParams() {
        androidx.coordinatorlayout.widget.CoordinatorLayout.LayoutParams lp =
            new androidx.coordinatorlayout.widget.CoordinatorLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, dp(66));
        lp.gravity = Gravity.BOTTOM;
        return lp;
    }

    private ViewGroup.LayoutParams match() {
        return new ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT);
    }

    private FrameLayout cover(View body) {
        FrameLayout frame = new FrameLayout(activity);
        frame.setBackgroundColor(BLACK);
        frame.addView(body, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        frame.setClickable(true);
        return frame;
    }

    private View lockBody() {
        LinearLayout col = centered();
        ImageView logo = new ImageView(activity);
        logo.setImageResource(R.drawable.logo_gold);
        logo.setAdjustViewBounds(true);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(dp(240), ViewGroup.LayoutParams.WRAP_CONTENT);
        lp.bottomMargin = dp(28);
        logo.setLayoutParams(lp);
        logo.setContentDescription("ENESMA Realty");
        Button unlock = goldButton("Unlock");
        unlock.setOnClickListener(v -> {
            if (session.read().isEmpty()) unlock();
            else promptBiometricThenUnlock();
        });
        col.addView(logo);
        col.addView(unlock);
        return col;
    }

    private void promptBiometricThenUnlock() {
        int authenticators = Build.VERSION.SDK_INT >= 30
            ? BiometricManager.Authenticators.BIOMETRIC_STRONG | BiometricManager.Authenticators.DEVICE_CREDENTIAL
            : BiometricManager.Authenticators.BIOMETRIC_WEAK;
        if (BiometricManager.from(activity).canAuthenticate(authenticators) != BiometricManager.BIOMETRIC_SUCCESS) {
            unlock();
            return;
        }
        promptBiometric();
    }

    private View offlineBody() {
        LinearLayout col = centered();
        TextView title = new TextView(activity);
        title.setText("No Connection");
        title.setTextColor(WHITE);
        title.setTextSize(TypedValue.COMPLEX_UNIT_SP, 22);
        title.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams tp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        tp.bottomMargin = dp(22);
        title.setLayoutParams(tp);
        Button again = goldButton("Try Again");
        again.setOnClickListener(v -> tryAgain());
        col.addView(title);
        col.addView(again);
        return col;
    }

    private LinearLayout centered() {
        LinearLayout col = new LinearLayout(activity);
        col.setOrientation(LinearLayout.VERTICAL);
        col.setGravity(Gravity.CENTER);
        col.setBackgroundColor(BLACK);
        col.setPadding(dp(32), dp(32), dp(32), dp(32));
        return col;
    }

    private Button goldButton(String label) {
        Button button = new Button(activity);
        button.setText(label);
        button.setAllCaps(false);
        button.setTextColor(BLACK);
        button.setTextSize(TypedValue.COMPLEX_UNIT_SP, 16);
        GradientDrawable bg = new GradientDrawable(GradientDrawable.Orientation.LEFT_RIGHT, new int[] { GOLD, GOLD_DIM });
        bg.setCornerRadius(dp(8));
        button.setBackground(bg);
        button.setPadding(dp(28), dp(12), dp(28), dp(12));
        return button;
    }

    private void openTab(String id) {
        profileArmed = "profile".equals(id);
        pendingProfile = profileArmed;
        select(id, false);
        String url = urlFor(id);
        if ("profile".equals(id) || "home".equals(id) || "calculators".equals(id)) {
            if (isHub(webView.getUrl())) {
                String frag = "calculators".equals(id) ? "#/calculators" : "#/";
                webView.evaluateJavascript("location.hash=" + JSONObject.quote(frag), null);
                if (pendingProfile) webView.evaluateJavascript("window.__enesmaOpenProfile && window.__enesmaOpenProfile()", null);
                pendingProfile = false;
                return;
            }
        }
        pendingUrl = url;
        webView.loadUrl(url);
    }

    private String urlFor(String id) {
        for (String[] tab : TABS) if (tab[0].equals(id)) return tab[2];
        return HubLinks.HUB;
    }

    private void select(String id, boolean unused) {
        selected = id;
        for (int i = 0; i < TABS.length; i++) {
            boolean on = TABS[i][0].equals(id);
            int color = on ? GOLD : MUTED;
            labels[i].setTextColor(color);
            icons[i].setImageTintList(ColorStateList.valueOf(color));
        }
    }

    private int iconFor(String id) {
        if ("transactions".equals(id)) return R.drawable.ic_tab_transactions;
        if ("esign".equals(id)) return R.drawable.ic_tab_esign;
        if ("calculators".equals(id)) return R.drawable.ic_tab_calculators;
        if ("profile".equals(id)) return R.drawable.ic_tab_profile;
        return R.drawable.ic_tab_home;
    }

    private int dp(int value) {
        return Math.round(value * activity.getResources().getDisplayMetrics().density);
    }

    private String readAsset(String name) {
        try (InputStream in = activity.getAssets().open(name)) {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[4096];
            int n;
            while ((n = in.read(buf)) >= 0) out.write(buf, 0, n);
            return out.toString(StandardCharsets.UTF_8.name());
        } catch (Exception e) {
            return "";
        }
    }

    private void saveShot() {
        View root = activity.getWindow().getDecorView();
        if (root.getWidth() < 2 || root.getHeight() < 2) return;
        Bitmap bmp = Bitmap.createBitmap(root.getWidth(), root.getHeight(), Bitmap.Config.ARGB_8888);
        root.draw(new Canvas(bmp));
        File out = new File(activity.getCacheDir(), "shot.png");
        try (FileOutputStream stream = new FileOutputStream(out)) {
            bmp.compress(Bitmap.CompressFormat.PNG, 100, stream);
            Log.i("ENESMA", "shot");
        } catch (Exception e) {
            Log.w("ENESMA", "shot failed");
        }
        bmp.recycle();
    }

    private void onSession(String token) {
        if (token == null || token.isEmpty()) {
            session.clear();
            clearSessionCookie();
            unlocked = true;
            hideTabs();
            return;
        }
        session.save(token);
        setSessionCookie(token, () -> {});
    }

    private void onDevice(String token) {
        if (token == null || token.isEmpty()) return;
        session.saveDevice(token);
        restoreDeviceCookie(() -> {});
        boolean blocked = lockView.getVisibility() == View.VISIBLE || offlineView.getVisibility() == View.VISIBLE;
        if (!blocked) showTabs();
    }

    private final class Js {
        @JavascriptInterface
        public void post(String json) {
            activity.runOnUiThread(() -> handle(json));
        }
    }

    private void handle(String json) {
        try {
            JSONObject msg = new JSONObject(json);
            String type = msg.optString("type");
            if ("session".equals(type)) onSession(msg.optString("token"));
            else if ("device".equals(type)) onDevice(msg.optString("token"));
            else if ("open".equals(type)) openUrl(msg.optString("url"));
            else if ("share".equals(type)) share(msg.optString("title"), msg.optString("text"), msg.optString("url"));
            else if ("pick-image".equals(type)) files.pick();
            else if (BuildConfig.DEBUG && "offline".equals(type)) showOffline();
            else if (BuildConfig.DEBUG && "shot".equals(type)) saveShot();
        } catch (Exception e) {
            Log.w("ENESMA", "bridge message dropped");
        }
    }

}
