package et.hayattech.fawz;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Build;
import android.webkit.CookieManager;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import org.json.JSONObject;

/** While FAWZ is closed, asks every few minutes if the staff sold something, and tells the owner. */
public class Alerts extends JobService {
  static final int JOB = 7, NOTE = 7;
  static final long EVERY = 5 * 60 * 1000;
  static final String CHANNEL = "sales";

  static SharedPreferences box(Context c) { return c.getSharedPreferences("alerts", 0); }
  static NotificationManager notes(Context c) { return (NotificationManager) c.getSystemService(NOTIFICATION_SERVICE); }
  static boolean on(Context c) { return box(c).getBoolean("want", false) && notes(c).areNotificationsEnabled(); }
  static boolean refused(Context c) { return box(c).getBoolean("want", false) && !notes(c).areNotificationsEnabled(); }

  static void want(Context c) {
    box(c).edit().putBoolean("want", true).apply();
    if (Build.VERSION.SDK_INT >= 26) notes(c).createNotificationChannel(new NotificationChannel(CHANNEL, c.getString(R.string.sales), NotificationManager.IMPORTANCE_HIGH));
  }

  // the page is open and the owner has seen every record up to rev
  static void mark(Context c, String rev, String lang) {
    long n = -1;
    try { n = Long.parseLong(rev); } catch (NumberFormatException e) { /* signed out */ }
    box(c).edit().putLong("rev", n).putString("lang", lang).apply();
    if (n >= 0 && on(c)) plan(c); else ((JobScheduler) c.getSystemService(JOB_SCHEDULER_SERVICE)).cancel(JOB);
  }

  static void plan(Context c) {
    ((JobScheduler) c.getSystemService(JOB_SCHEDULER_SERVICE)).schedule(new JobInfo.Builder(JOB, new ComponentName(c, Alerts.class))
      .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).setMinimumLatency(EVERY).setPersisted(true).build());
  }

  @Override public boolean onStartJob(JobParameters p) {
    String cookie = CookieManager.getInstance().getCookie(MainActivity.HOME);
    long rev = box(this).getLong("rev", -1);
    if (rev < 0 || cookie == null || !on(this)) return false;
    new Thread(() -> {
      boolean go = true;
      try { go = ask(cookie, rev); } catch (Exception e) { /* no internet now, it asks again later */ }
      jobFinished(p, false);
      if (go) plan(this);
    }).start();
    return true;
  }
  @Override public boolean onStopJob(JobParameters p) { return true; }

  // false when the phone is signed out
  boolean ask(String cookie, long rev) throws Exception {
    HttpURLConnection h = (HttpURLConnection) new URL(MainActivity.HOME + "api/alerts").openConnection();
    try {
      h.setConnectTimeout(15000); h.setReadTimeout(15000); h.setInstanceFollowRedirects(false); h.setDoOutput(true);
      h.setRequestProperty("Content-Type", "application/json"); h.setRequestProperty("Cookie", cookie);
      h.getOutputStream().write(new JSONObject().put("since", rev).put("lang", box(this).getString("lang", "en")).toString().getBytes("UTF-8"));
      int s = h.getResponseCode();
      if (s != 200) return s != 401;
      ByteArrayOutputStream o = new ByteArrayOutputStream(); byte[] b = new byte[4096]; InputStream in = h.getInputStream();
      for (int n; (n = in.read(b)) > 0;) o.write(b, 0, n);
      JSONObject r = new JSONObject(o.toString("UTF-8"));
      if (box(this).getLong("rev", -1) != rev) return true; // FAWZ was opened meanwhile
      if (r.optInt("n") > 0) tell(r.getString("title"), r.optString("body"));
      box(this).edit().putLong("rev", r.getLong("rev")).apply();
      return true;
    } finally { h.disconnect(); }
  }

  void tell(String title, String body) {
    Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse(MainActivity.HOME + "#bell"), this, MainActivity.class);
    PendingIntent open = PendingIntent.getActivity(this, 0, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    Notification.Builder n = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(this, CHANNEL) : new Notification.Builder(this).setPriority(Notification.PRIORITY_HIGH).setDefaults(Notification.DEFAULT_ALL);
    notes(this).notify(NOTE, n.setSmallIcon(R.drawable.bell).setColor(0xFF0F45C4).setContentTitle(title).setContentText(body).setContentIntent(open).setAutoCancel(true).build());
  }
}
