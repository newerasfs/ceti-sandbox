package ru.cetisandbox.game;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.util.Base64;
import android.view.WindowInsets;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.Collections;

public final class GameActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    private static final String START = "https://" + HOST + "/game/index.html";
    private static final int EXPORT_PNG = 1;
    private static final int MAX_ENCODED_PNG = 44 * 1024 * 1024;

    private WebView web;
    private String pendingPng;

    @Override public void onCreate(Bundle saved) {
        super.onCreate(saved);
        web = new WebView(this);
        web.setBackgroundColor(Color.rgb(16, 22, 35));
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        web.addJavascriptInterface(new PhotoExport(), "CetiAndroid");
        web.setWebChromeClient(new WebChromeClient());
        web.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                return readGameAsset(request.getUrl());
            }

            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (isLocal(uri)) return false;
                if (request.isForMainFrame() && request.hasGesture() && "https".equals(uri.getScheme())) {
                    try {
                        startActivity(new Intent(Intent.ACTION_VIEW, uri));
                    } catch (ActivityNotFoundException error) {
                        showMessage("Не найден браузер для ссылки");
                    }
                }
                return true;
            }
        });

        FrameLayout screen = new FrameLayout(this);
        screen.setBackgroundColor(Color.rgb(16, 22, 35));
        screen.addView(web, new FrameLayout.LayoutParams(-1, -1));
        if (Build.VERSION.SDK_INT >= 30) {
            screen.setOnApplyWindowInsetsListener((view, insets) -> {
                android.graphics.Insets edges = insets.getInsets(
                    WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
                view.setPadding(edges.left, edges.top, edges.right, edges.bottom);
                return insets;
            });
        }
        setContentView(screen);
        web.loadUrl(START);
    }

    private static boolean isLocal(Uri uri) {
        return "https".equals(uri.getScheme()) && HOST.equals(uri.getHost()) && uri.getPort() == -1;
    }

    private WebResourceResponse readGameAsset(Uri uri) {
        if (!isLocal(uri)) return errorResponse(403, "Forbidden");
        String path = uri.getPath();
        if (path == null || !path.startsWith("/game/")) return errorResponse(404, "Not Found");
        String asset = path.substring(1);
        for (String segment : asset.split("/", -1)) {
            if (segment.isEmpty() || segment.equals(".") || segment.equals("..") || segment.contains("\\")) {
                return errorResponse(404, "Not Found");
            }
        }
        try {
            String type = mediaType(path);
            String charset = type.startsWith("text/") || type.equals("application/json") ? "UTF-8" : null;
            return new WebResourceResponse(type, charset, 200, "OK",
                Collections.emptyMap(), getAssets().open(asset));
        } catch (IOException error) {
            return errorResponse(404, "Not Found");
        }
    }

    private static WebResourceResponse errorResponse(int status, String reason) {
        return new WebResourceResponse("text/plain", "UTF-8", status, reason, Collections.emptyMap(),
            new ByteArrayInputStream(reason.getBytes(StandardCharsets.UTF_8)));
    }

    private static String mediaType(String path) {
        switch (path.substring(path.lastIndexOf('.') + 1)) {
            case "html": return "text/html";
            case "js": return "text/javascript";
            case "css": return "text/css";
            case "json": return "application/json";
            case "txt":
            case "md": return "text/plain";
            case "jpg": return "image/jpeg";
            case "png": return "image/png";
            case "svg": return "image/svg+xml";
            case "ttf": return "font/ttf";
            case "glb": return "model/gltf-binary";
            case "wasm": return "application/wasm";
            default: return "application/octet-stream";
        }
    }

    public final class PhotoExport {
        @JavascriptInterface public void savePng(String name, String data) {
            if (data == null || data.length() > MAX_ENCODED_PNG ||
                name == null || !name.matches("Ceti-[0-9]+x[0-9]+\\.png")) return;
            runOnUiThread(() -> {
                if (pendingPng != null) return;
                pendingPng = data;
                Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT)
                    .addCategory(Intent.CATEGORY_OPENABLE)
                    .setType("image/png")
                    .putExtra(Intent.EXTRA_TITLE, name);
                try {
                    startActivityForResult(intent, EXPORT_PNG);
                } catch (ActivityNotFoundException error) {
                    pendingPng = null;
                    showMessage("Не удалось открыть окно сохранения");
                }
            });
        }
    }

    @Override protected void onActivityResult(int requestCode, int resultCode, Intent result) {
        super.onActivityResult(requestCode, resultCode, result);
        if (requestCode != EXPORT_PNG) return;
        String png = pendingPng;
        pendingPng = null;
        if (resultCode != RESULT_OK || result == null || result.getData() == null || png == null) return;
        Uri destination = result.getData();
        new Thread(() -> {
            try (OutputStream output = getContentResolver().openOutputStream(destination)) {
                if (output == null) throw new IOException("Missing output stream");
                output.write(Base64.decode(png, Base64.NO_WRAP));
            } catch (IllegalArgumentException | IOException error) {
                runOnUiThread(() -> showMessage("Не удалось сохранить снимок"));
            }
        }, "ceti-save-png").start();
    }

    private void showMessage(String message) {
        Toast.makeText(this, message, Toast.LENGTH_SHORT).show();
    }

    @Override public void onBackPressed() {
        if (web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }

    @Override protected void onPause() {
        web.onPause();
        super.onPause();
    }

    @Override protected void onResume() {
        super.onResume();
        web.onResume();
    }

    @Override protected void onDestroy() {
        web.removeJavascriptInterface("CetiAndroid");
        web.destroy();
        super.onDestroy();
    }
}
