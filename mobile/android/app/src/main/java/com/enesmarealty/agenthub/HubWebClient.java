package com.enesmarealty.agenthub;

import android.graphics.Bitmap;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import com.getcapacitor.Bridge;
import com.getcapacitor.BridgeWebViewClient;

public final class HubWebClient extends BridgeWebViewClient {
    private final HubShell shell;

    public HubWebClient(Bridge bridge, HubShell shell) {
        super(bridge);
        this.shell = shell;
    }

    @Override
    public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
        if (request != null && !request.isForMainFrame()) return false;
        String raw = request == null || request.getUrl() == null ? "" : request.getUrl().toString();
        return shell.takeover(raw);
    }

    @Override
    public void onPageStarted(WebView view, String url, Bitmap favicon) {
        super.onPageStarted(view, url, favicon);
        shell.onPage(url);
    }

    @Override
    public void onPageFinished(WebView view, String url) {
        super.onPageFinished(view, url);
        shell.onPageFinished(view, url);
    }

    @Override
    public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
        if (request != null && request.isForMainFrame() && error != null) {
            int code = error.getErrorCode();
            if (code == ERROR_HOST_LOOKUP || code == ERROR_CONNECT || code == ERROR_TIMEOUT || code == ERROR_IO || !shell.isOnline()) {
                shell.showOffline();
            }
        }
        super.onReceivedError(view, request, error);
    }
}
