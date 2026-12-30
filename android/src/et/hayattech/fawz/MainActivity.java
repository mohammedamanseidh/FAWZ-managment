package et.hayattech.fawz;

import android.Manifest;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ContentValues;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import android.view.Gravity;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;
import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;

/** The FAWZ page in an app of its own, with what a page alone cannot do: camera, saving the report, sharing and Back. */
public class MainActivity extends Activity {
  static final String HOST = "fawz-production.up.railway.app", HOME = "https://" + HOST + "/";
  static final int PICK = 1, STORAGE = 2, ALERTS = 3;
  FrameLayout root;
  WebView web;
  View offline;
  ValueCallback<Uri[]> picking;
  Uri shot;
  String waitName;
  byte[] waitData;
  boolean failed;

  @Override protected void onCreate(Bundle state) {
    super.onCreate(state);
    root = new FrameLayout(this);
    root.setBackgroundColor(0xFFDFEAFF);
    setContentView(root);
    bars();
    makeWeb();
    if (state == null || web.restoreState(state) == null) open(getIntent());
    if (Build.VERSION.SDK_INT >= 33) getOnBackInvokedDispatcher().registerOnBackInvokedCallback(0, this::back);
  }

  // keep the page clear of the status bar, the navigation bar and the keyboard
  void bars() {
    if (Build.VERSION.SDK_INT >= 30) {
      getWindow().setDecorFitsSystemWindows(false);
      getWindow().setStatusBarColor(Color.TRANSPARENT);
      getWindow().setNavigationBarColor(Color.TRANSPARENT);
      root.setOnApplyWindowInsetsListener((v, in) -> {
        Insets b = in.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
        v.setPadding(b.left, b.top, b.right, b.bottom);
        return WindowInsets.CONSUMED;
      });
      WindowInsetsController c = getWindow().getInsetsController();
      int dark = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
      if (c != null) c.setSystemBarsAppearance(dark, dark);
    }
  }

  void makeWeb() {
    web = new WebView(this);
    web.setBackgroundColor(0xFFDFEAFF);
    WebSettings s = web.getSettings();
    s.setJavaScriptEnabled(true);
    s.setDomStorageEnabled(true);
    s.setAllowFileAccess(false);
    s.setAllowContentAccess(false);
    s.setTextZoom(100);
    s.setUserAgentString(s.getUserAgentString() + " FAWZ-Android/1");
    web.addJavascriptInterface(new Page(), "FawzApp");
    web.setWebViewClient(new WebViewClient() {
      @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
        Uri u = r.getUrl();
        if (ours(u)) return false;
        outside(new Intent(Intent.ACTION_VIEW, u)); // the FAWZ page and its app tools never load another site
        return true;
      }
      @Override public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) { if (r.isForMainFrame()) { failed = true; showOffline(true); } }
      @Override public void onPageFinished(WebView v, String url) { if (!failed) showOffline(false); }
      @Override public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) { root.removeView(web); web.destroy(); makeWeb(); web.loadUrl(HOME); return true; }
    });
    web.setWebChromeClient(new WebChromeClient() {
      @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) { if (picking != null) picking.onReceiveValue(null); picking = cb; pick(); return true; }
    });
    root.addView(web, 0, new FrameLayout.LayoutParams(-1, -1));
  }

  void told() { web.evaluateJavascript("window.fawzAlerts&&fawzAlerts()", null); }

  static boolean ours(Uri u) { return u != null && "https".equals(u.getScheme()) && HOST.equals(u.getHost()) && ("".equals(u.getPath()) || "/".equals(u.getPath())); }

  void open(Intent i) {
    Uri u = i == null ? null : i.getData();
    failed = false;
    web.loadUrl(ours(u) ? u.toString() : HOME);
  }

  @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); setIntent(i); if (ours(i.getData())) open(i); }

  boolean outside(Intent i) {
    try { startActivity(i); return true; } catch (ActivityNotFoundException | SecurityException e) { return false; }
  }

  // ---------- Back closes what is open in the page first
  void back() {
    if (offline != null && offline.getVisibility() == View.VISIBLE) { finish(); return; }
    web.evaluateJavascript("!!(window.fawzBack&&window.fawzBack())", r -> { if (!"true".equals(r)) moveTaskToBack(true); });
  }
  @Override public void onBackPressed() { back(); }

  // ---------- a photo of the goods, from the camera or from the phone
  void pick() {
    Intent get = new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType("image/*");
    Intent ask = Intent.createChooser(get, getString(R.string.photo));
    shot = null;
    if (Build.VERSION.SDK_INT >= 29) {
      Intent cam = new Intent(MediaStore.ACTION_IMAGE_CAPTURE);
      if (cam.resolveActivity(getPackageManager()) != null) {
        ContentValues v = new ContentValues();
        v.put(MediaStore.Images.Media.DISPLAY_NAME, "FAWZ-" + System.currentTimeMillis() + ".jpg");
        v.put(MediaStore.Images.Media.MIME_TYPE, "image/jpeg");
        v.put(MediaStore.Images.Media.RELATIVE_PATH, Environment.DIRECTORY_PICTURES + "/FAWZ");
        try { shot = getContentResolver().insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, v); } catch (RuntimeException e) { shot = null; }
        if (shot != null) ask.putExtra(Intent.EXTRA_INITIAL_INTENTS, new Intent[] {cam.putExtra(MediaStore.EXTRA_OUTPUT, shot).addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION | Intent.FLAG_GRANT_READ_URI_PERMISSION)});
      }
    }
    try { startActivityForResult(ask, PICK); } catch (ActivityNotFoundException e) { picked(null); }
  }
  void picked(Uri u) {
    if (shot != null && !shot.equals(u)) getContentResolver().delete(shot, null, null);
    shot = null;
    if (picking != null) picking.onReceiveValue(u == null ? null : new Uri[] {u});
    picking = null;
  }
  @Override protected void onActivityResult(int code, int result, Intent d) {
    super.onActivityResult(code, result, d);
    if (code != PICK) return;
    if (result != RESULT_OK) picked(null);
    else picked(d != null && d.getData() != null ? d.getData() : shot);
  }

  // ---------- what the page can ask for
  class Page {
    @JavascriptInterface public void save(String name, String data) {
      byte[] b = Base64.decode(data, Base64.DEFAULT);
      runOnUiThread(() -> store(name.replaceAll("[^A-Za-z0-9._-]", ""), b));
    }
    // notifications when the staff sell. The page says up to which record the owner has seen, and "" when signed out.
    @JavascriptInterface public void mark(String rev, String lang) { Alerts.mark(MainActivity.this, rev, lang); }
    @JavascriptInterface public boolean alertsOn() { return Alerts.on(MainActivity.this); }
    @JavascriptInterface public boolean alertsNo() { return Alerts.refused(MainActivity.this); }
    @JavascriptInterface public void alerts() {
      runOnUiThread(() -> {
        Alerts.want(MainActivity.this);
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) requestPermissions(new String[] {Manifest.permission.POST_NOTIFICATIONS}, ALERTS);
        else told();
      });
    }
    @JavascriptInterface public void share(String text) {
      runOnUiThread(() -> outside(Intent.createChooser(new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text), null)));
    }
  }

  // the report goes to Downloads and opens at once
  void store(String name, byte[] b) {
    try {
      if (Build.VERSION.SDK_INT >= 29) {
        ContentValues v = new ContentValues();
        v.put(MediaStore.Downloads.DISPLAY_NAME, name);
        v.put(MediaStore.Downloads.MIME_TYPE, "application/pdf");
        Uri u = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
        try (OutputStream o = getContentResolver().openOutputStream(u)) { o.write(b); }
        say(R.string.saved);
        outside(new Intent(Intent.ACTION_VIEW).setDataAndType(u, "application/pdf").addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION));
      } else if (checkSelfPermission(Manifest.permission.WRITE_EXTERNAL_STORAGE) != PackageManager.PERMISSION_GRANTED) {
        waitName = name; waitData = b;
        requestPermissions(new String[] {Manifest.permission.WRITE_EXTERNAL_STORAGE}, STORAGE);
      } else {
        File dir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS);
        dir.mkdirs();
        try (OutputStream o = new FileOutputStream(new File(dir, name))) { o.write(b); }
        say(R.string.saved);
      }
    } catch (Exception e) { say(R.string.not_saved); }
  }
  @Override public void onRequestPermissionsResult(int code, String[] p, int[] r) {
    super.onRequestPermissionsResult(code, p, r);
    if (code == ALERTS) { told(); return; }
    if (code != STORAGE || waitData == null) return;
    byte[] b = waitData; waitData = null;
    if (r.length > 0 && r[0] == PackageManager.PERMISSION_GRANTED) store(waitName, b); else say(R.string.not_saved);
  }
  void say(int s) { Toast.makeText(this, s, Toast.LENGTH_LONG).show(); }

  // ---------- the first opening needs internet. After that the page opens without it.
  void showOffline(boolean on) {
    if (offline == null) {
      if (!on) return;
      int p = (int) (24 * getResources().getDisplayMetrics().density);
      LinearLayout l = new LinearLayout(this);
      l.setOrientation(LinearLayout.VERTICAL);
      l.setGravity(Gravity.CENTER);
      l.setPadding(p, p, p, p);
      l.setBackgroundColor(0xFFDFEAFF);
      TextView t = new TextView(this);
      t.setText(R.string.offline);
      t.setTextSize(18);
      t.setTextColor(0xFF0A1B3D);
      t.setGravity(Gravity.CENTER);
      t.setPadding(0, 0, 0, p);
      Button b = new Button(this);
      b.setText(R.string.again);
      b.setAllCaps(false);
      b.setTextSize(17);
      b.setTextColor(Color.WHITE);
      b.setBackgroundResource(R.drawable.button);
      b.setPadding(p, 0, p, 0);
      b.setOnClickListener(v -> { failed = false; open(getIntent()); });
      l.addView(t);
      l.addView(b, new LinearLayout.LayoutParams(-2, 2 * p + p / 6));
      l.setClickable(true);
      root.addView(offline = l, new FrameLayout.LayoutParams(-1, -1));
    }
    offline.setVisibility(on ? View.VISIBLE : View.GONE);
  }

  @Override protected void onSaveInstanceState(Bundle s) { super.onSaveInstanceState(s); web.saveState(s); }
  @Override protected void onPause() { super.onPause(); CookieManager.getInstance().flush(); web.onPause(); }
  @Override protected void onResume() { super.onResume(); web.onResume(); }
  @Override protected void onDestroy() { if (picking != null) picked(null); root.removeView(web); web.destroy(); super.onDestroy(); }
}
