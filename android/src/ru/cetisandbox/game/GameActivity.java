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
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.nio.ByteBuffer;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.Collections;

public final class GameActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    private static final String START = "https://" + HOST + "/game/index.html";
    private static final int EXPORT_PNG = 1;
    private static final int MAX_PNG = 33 * 1024 * 1024;

    private WebView web;
    private final PhotoExport photos = new PhotoExport();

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
        web.addJavascriptInterface(photos, "CetiAndroid");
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

    // WebView dispatches @JavascriptInterface calls on its private bridge
    // thread. Each call acknowledges at most 48 KiB of decoded data.
    public final class PhotoExport {
        private File file;
        private FileOutputStream stream;
        private String title;
        private int id, remaining;
        private boolean picking, copying, closed;

        @JavascriptInterface public synchronized int beginPng(String name, int bytes) {
            if (closed || file != null || bytes < 24 || bytes > MAX_PNG ||
                name == null || !name.matches("Ceti-[1-9][0-9]{0,3}x[1-9][0-9]{0,3}\\.png")) return 0;
            try {
                file = File.createTempFile("ceti-", ".png", getCacheDir());
                stream = new FileOutputStream(file);
                title = name;
                remaining = bytes;
                return ++id;
            } catch (IOException error) {
                release();
                return 0;
            }
        }

        @JavascriptInterface public synchronized boolean appendPng(int token, String part) {
            if (closed || token != id || stream == null) return false;
            try {
                if (part == null || part.length() > 65536) throw new IOException("PNG chunk");
                byte[] data = Base64.decode(part, Base64.NO_WRAP);
                if (data.length == 0 || data.length > remaining) throw new IOException("PNG length");
                if (stream.getChannel().position() == 0) validateHeader(data);
                stream.write(data);
                remaining -= data.length;
                return true;
            } catch (IllegalArgumentException | IOException error) {
                release();
                return false;
            }
        }

        private void validateHeader(byte[] data) throws IOException {
            if (data.length < 24) throw new IOException("Short PNG");
            ByteBuffer header = ByteBuffer.wrap(data);
            if (header.getLong() != 0x89504e470d0a1a0aL || header.getInt() != 13 ||
                header.getInt() != 0x49484452) throw new IOException("PNG header");
            int width = header.getInt(), height = header.getInt(), edge = Math.max(width, height);
            if (width <= 0 || height <= 0 || (edge != 1920 && edge != 2560 && edge != 3840) ||
                !title.equals("Ceti-" + width + "x" + height + ".png")) throw new IOException("PNG dimensions");
        }

        @JavascriptInterface public synchronized void cancelPng(int token) {
            if (token == id && stream != null) release();
        }

        @JavascriptInterface public synchronized boolean finishPng(int token) {
            if (closed || token != id || stream == null || remaining != 0) return false;
            try {
                stream.close();
                stream = null;
            } catch (IOException error) {
                release();
                return false;
            }
            picking = true;
            runOnUiThread(() -> pick(token));
            return true;
        }

        private synchronized void pick(int token) {
            if (closed || token != id || !picking) return;
            Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT)
                .addCategory(Intent.CATEGORY_OPENABLE)
                .setType("image/png")
                .putExtra(Intent.EXTRA_TITLE, title);
            try {
                startActivityForResult(intent, EXPORT_PNG);
            } catch (ActivityNotFoundException | SecurityException error) {
                showMessage("Не удалось открыть окно сохранения");
                result(null);
            }
        }

        synchronized void result(Uri destination) {
            if (closed || !picking) return;
            picking = false;
            copying = true;
            final int token = id;
            final File source = file;
            new Thread(() -> {
                try {
                    if (destination != null) {
                        try (FileInputStream input = new FileInputStream(source);
                             OutputStream output = getContentResolver().openOutputStream(destination)) {
                            if (output == null) throw new IOException("Missing output stream");
                            byte[] buffer = new byte[49152];
                            int n;
                            while ((n = input.read(buffer)) != -1) output.write(buffer, 0, n);
                        }
                    }
                } catch (IOException | RuntimeException error) {
                    runOnUiThread(() -> { if (!isDestroyed()) showMessage("Не удалось сохранить снимок"); });
                } finally {
                    synchronized (PhotoExport.this) { release(); }
                    runOnUiThread(() -> {
                        if (!isDestroyed()) web.evaluateJavascript(
                            "window.cetiPngFinished && window.cetiPngFinished(" + token + ")", null);
                    });
                }
            }, "ceti-save-png").start();
        }

        private void release() {
            if (stream != null) try { stream.close(); } catch (IOException ignored) {}
            if (file != null) file.delete();
            stream = null;
            file = null;
            picking = copying = false;
        }

        synchronized void shutdown() {
            closed = true;
            if (!copying && file != null) new Thread(() -> {
                synchronized (PhotoExport.this) { release(); }
            }, "ceti-cancel-png").start();
        }
    }

    @Override protected void onActivityResult(int requestCode, int resultCode, Intent result) {
        super.onActivityResult(requestCode, resultCode, result);
        if (requestCode == EXPORT_PNG)
            photos.result(resultCode == RESULT_OK && result != null ? result.getData() : null);
    }

    private void showMessage(String message) {
        Toast.makeText(this, message, Toast.LENGTH_SHORT).show();
    }

    @Override public void onBackPressed() {
        if (web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }

    @Override protected void onPause() {
        web.evaluateJavascript("window.dispatchEvent(new Event('ceti-pause'))", null);
        web.onPause();
        super.onPause();
    }

    @Override protected void onResume() {
        super.onResume();
        web.onResume();
        web.evaluateJavascript("window.dispatchEvent(new Event('ceti-resume'))", null);
    }

    @Override protected void onDestroy() {
        photos.shutdown();
        web.removeJavascriptInterface("CetiAndroid");
        web.destroy();
        super.onDestroy();
    }
}
