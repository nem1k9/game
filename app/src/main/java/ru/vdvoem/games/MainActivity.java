package ru.vdvoem.games;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowManager;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

import androidx.annotation.NonNull;
import androidx.webkit.WebViewAssetLoader;

public class MainActivity extends Activity {

    static final int REQ_PERMS = 41;
    static final int REQ_ENABLE = 42;
    static final int REQ_DISCOVERABLE = 43;

    private WebView web;
    private FrameLayout root;
    private BluetoothBridge bt;

    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);

        web = new WebView(this);
        web.setBackgroundColor(Color.parseColor("#F4EDE1"));
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);

        // Android 15+ рисует приложение под системными панелями — отступаем от них,
        // иначе кнопки сверху попадают под строку состояния
        root = new FrameLayout(this);
        root.setBackgroundColor(Color.parseColor("#F4EDE1"));
        root.addView(web, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
        root.setOnApplyWindowInsetsListener((v, insets) -> {
            int l, t, r, b;
            if (Build.VERSION.SDK_INT >= 30) {
                android.graphics.Insets bars = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
                android.graphics.Insets ime = insets.getInsets(WindowInsets.Type.ime());
                l = bars.left; t = bars.top; r = bars.right; b = Math.max(bars.bottom, ime.bottom);
                v.setPadding(l, t, r, b);
                return WindowInsets.CONSUMED;
            }
            l = insets.getSystemWindowInsetLeft(); t = insets.getSystemWindowInsetTop();
            r = insets.getSystemWindowInsetRight(); b = insets.getSystemWindowInsetBottom();
            v.setPadding(l, t, r, b);
            return insets.consumeSystemWindowInsets();
        });
        setContentView(root);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setTextZoom(100);
        s.setAllowFileAccess(false);

        final WebViewAssetLoader loader = new WebViewAssetLoader.Builder()
                .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this))
                .build();

        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                return loader.shouldInterceptRequest(request.getUrl());
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri u = request.getUrl();
                return !"appassets.androidplatform.net".equals(u.getHost());
            }
        });

        bt = new BluetoothBridge(this, web);
        web.addJavascriptInterface(bt, "AndroidBT");
        web.loadUrl("https://appassets.androidplatform.net/assets/www/index.html");
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        // App объявлен через const — это не свойство window, поэтому проверяем через typeof
        web.evaluateJavascript("(typeof App !== 'undefined') ? App.back() : false", value -> {
            if (!"true".equals(value)) {
                MainActivity.super.onBackPressed();
            }
        });
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, @NonNull String[] permissions, @NonNull int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == REQ_PERMS) bt.onPermissionsResult();
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == REQ_ENABLE) bt.onEnableResult(resultCode == RESULT_OK);
        if (requestCode == REQ_DISCOVERABLE) bt.onDiscoverableResult(resultCode != RESULT_CANCELED);
    }

    /** Цвет фона под системными панелями (вызывается при смене темы). */
    void setRootColor(int c) {
        if (root != null) root.setBackgroundColor(c);
    }

    @Override
    protected void onDestroy() {
        if (bt != null) bt.shutdown();
        if (web != null) web.destroy();
        super.onDestroy();
    }
}
