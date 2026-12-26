package pl.bezdroza.gra;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.WindowManager;
import android.webkit.*;
import java.io.*;
import java.util.Collections;
import org.json.JSONObject;

/** Okno gry: pliki HTML/JS z pamięci telefonu, zapisy w pamięci aplikacji, aktualizacje z GitHuba. */
public class MainActivity extends Activity {
    static final int SHELL = 1;                          // podnieś, gdy zmienia się sama aplikacja (nie gra)
    static final String REPO = "https://raw.githubusercontent.com/Sajmon12235/off-road/main/game/";
    static final String HOST = "appassets.androidplatform.net", HOME = "https://" + HOST + "/index.html";
    private WebView web;
    private Updater up;
    private volatile boolean busy;

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        if (Build.VERSION.SDK_INT >= 28) try {           // rysuj także obok wycięcia na aparat
            WindowManager.LayoutParams p = getWindow().getAttributes(); p.getClass().getField("layoutInDisplayCutoutMode").setInt(p, 1); getWindow().setAttributes(p);
        } catch (Exception ignored) { }
        up = new Updater(new File(getFilesDir(), "updates"), REPO, new Updater.Source() { public InputStream open(String p) throws IOException { return getAssets().open("game/" + p); } });
        up.starting();
        web = new WebView(this); web.setBackgroundColor(Color.rgb(185, 143, 102)); setContentView(web); hideBars();
        WebSettings s = web.getSettings(); s.setJavaScriptEnabled(true); s.setDomStorageEnabled(true); s.setMediaPlaybackRequiresUserGesture(false); s.setAllowFileAccess(false); s.setAllowContentAccess(false); s.setTextZoom(100); s.setCacheMode(WebSettings.LOAD_NO_CACHE);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER); web.setWebViewClient(new Client()); web.addJavascriptInterface(new Bridge(), "BezdrozaApp"); web.loadUrl(HOME);
    }

    private void hideBars() { getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_STABLE); }
    @Override public void onWindowFocusChanged(boolean f) { super.onWindowFocusChanged(f); if (f) hideBars(); }
    @Override protected void onPause() { web.evaluateJavascript("window.game&&game.leave&&game.leave()", null); web.onPause(); super.onPause(); }
    @Override protected void onResume() { super.onResume(); web.onResume(); hideBars(); }
    @Override protected void onDestroy() { web.destroy(); super.onDestroy(); }
    @Override public void onBackPressed() {
        web.evaluateJavascript("!!(window.game&&game.back&&game.back())", new ValueCallback<String>() { public void onReceiveValue(String v) { if (!"true".equals(v)) finish(); } });
    }

    private void tell(final String type, final String data) {
        runOnUiThread(new Runnable() { public void run() { if (!isDestroyed()) web.evaluateJavascript("window.onApp&&onApp(" + JSONObject.quote(type) + "," + JSONObject.quote(data) + ")", null); } });
    }
    private static String why(Exception e) { return e instanceof java.net.UnknownHostException || e instanceof java.net.SocketTimeoutException || e instanceof java.net.ConnectException ? "Brak połączenia z internetem" : e instanceof IOException && e.getMessage() != null ? e.getMessage() : "Nie udało się pobrać aktualizacji"; }

    private final class Client extends WebViewClient {
        @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
            Uri u = r.getUrl(); if (!HOST.equals(u.getHost())) return null;
            String p = u.getPath() == null ? "" : u.getPath().replaceFirst("^/", ""); if (p.isEmpty()) p = "index.html";
            try { return new WebResourceResponse(mime(p), p.matches(".*\\.(html|js|json|txt)") ? "utf-8" : null, 200, "OK", Collections.singletonMap("Cache-Control", "no-store"), up.open(p)); }
            catch (IOException e) { return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", Collections.<String, String>emptyMap(), new ByteArrayInputStream(new byte[0])); }
        }
        @Override public boolean shouldOverrideUrlLoading(WebView v, String url) {
            Uri u = Uri.parse(url); if (HOST.equals(u.getHost())) return false; browse(u); return true;
        }
        private String mime(String p) { return p.endsWith(".html") ? "text/html" : p.endsWith(".js") ? "text/javascript" : p.endsWith(".json") ? "application/json" : p.endsWith(".webp") ? "image/webp" : p.endsWith(".woff2") ? "font/woff2" : "text/plain"; }
    }
    private void browse(Uri u) { if ("https".equals(u.getScheme()) || "http".equals(u.getScheme())) try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (Exception ignored) { } }

    private final class Bridge {
        private SharedPreferences sp() { return getSharedPreferences("zapisy", Context.MODE_PRIVATE); }
        @JavascriptInterface public int shell() { return SHELL; }
        @JavascriptInterface public String get(String k) { return sp().getString(k, null); }
        @JavascriptInterface public void set(String k, String v) { sp().edit().putString(k, v).commit(); }
        @JavascriptInterface public void ready() { up.started(); }
        @JavascriptInterface public void reload() { runOnUiThread(new Runnable() { public void run() { up.starting(); web.loadUrl(HOME); } }); }
        @JavascriptInterface public void check() { new Thread() { public void run() { try { tell("manifest", up.manifest()); } catch (Exception e) { tell("error", why(e)); } } }.start(); }
        @JavascriptInterface public void install() {
            if (busy) return; busy = true;
            new Thread() { public void run() {
                try { up.install(new Updater.Progress() { int last = -1; public void at(double d) { int n = (int) (d * 100); if (n != last) { last = n; tell("progress", String.valueOf(n)); } } }); tell("done", ""); }
                catch (Exception e) { tell("error", why(e)); } finally { busy = false; }
            } }.start();
        }
    }
}
