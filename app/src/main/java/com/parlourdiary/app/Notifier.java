package com.parlourdiary.app;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Build;

import java.util.Calendar;
import java.util.List;

/** Low-stock notifications and the daily morning stock check alarm. */
public final class Notifier {

    static final String CHANNEL = "low_stock";
    static final String EXTRA_OPEN = "open";
    static final int DAILY_ID = 1000;
    private static final String PREFS = "notify";

    private Notifier() { }

    static boolean allowed(Context c) {
        if (Build.VERSION.SDK_INT >= 33
                && c.checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            return false;
        }
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        return nm == null || nm.areNotificationsEnabled();
    }

    static void ensureChannel(Context c) {
        if (Build.VERSION.SDK_INT < 26) return;
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        if (nm.getNotificationChannel(CHANNEL) == null) {
            NotificationChannel ch = new NotificationChannel(CHANNEL, "Low stock", NotificationManager.IMPORTANCE_HIGH);
            ch.setDescription("When a product is running low or finished");
            nm.createNotificationChannel(ch);
        }
    }

    /** Shows a notification that opens the Products screen when tapped. */
    @SuppressWarnings("deprecation")
    static void post(Context c, int id, String title, String text, List<String> lines) {
        if (!allowed(c)) return;
        ensureChannel(c);
        Intent open = new Intent(c, MainActivity.class)
                .putExtra(EXTRA_OPEN, "products")
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent pi = PendingIntent.getActivity(c, id, open,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);

        Notification.Builder b = Build.VERSION.SDK_INT >= 26
                ? new Notification.Builder(c, CHANNEL)
                : new Notification.Builder(c).setPriority(Notification.PRIORITY_HIGH);
        b.setSmallIcon(R.drawable.ic_stat_stock)
                .setColor(0xFF7A2E5A)
                .setContentTitle(title)
                .setContentText(text)
                .setAutoCancel(true)
                .setContentIntent(pi);
        if (lines != null && lines.size() > 1) {
            Notification.InboxStyle style = new Notification.InboxStyle().setBigContentTitle(title);
            for (String l : lines) style.addLine(l);
            b.setStyle(style);
        } else {
            b.setStyle(new Notification.BigTextStyle().bigText(text));
        }
        c.getSystemService(NotificationManager.class).notify(id, b.build());
    }

    // ------------------------------------------------------------ daily alarm

    static void saveSchedule(Context c, boolean enabled, int hour) {
        c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
                .putBoolean("daily", enabled).putInt("hour", hour).apply();
        schedule(c);
    }

    /** (Re)creates or cancels the once-a-day alarm according to the saved settings. */
    static void schedule(Context c) {
        SharedPreferences p = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        boolean enabled = p.getBoolean("daily", false);
        int hour = p.getInt("hour", 10);
        AlarmManager am = c.getSystemService(AlarmManager.class);
        Intent i = new Intent(c, StockAlarmReceiver.class).setAction(StockAlarmReceiver.ACTION_CHECK);
        PendingIntent pi = PendingIntent.getBroadcast(c, 1, i,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        am.cancel(pi);
        if (!enabled) return;

        Calendar cal = Calendar.getInstance();
        cal.set(Calendar.HOUR_OF_DAY, hour);
        cal.set(Calendar.MINUTE, 0);
        cal.set(Calendar.SECOND, 0);
        cal.set(Calendar.MILLISECOND, 0);
        if (cal.getTimeInMillis() <= System.currentTimeMillis()) cal.add(Calendar.DAY_OF_YEAR, 1);
        // Inexact: Android may deliver it a little later to save battery; needs no special permission.
        am.setInexactRepeating(AlarmManager.RTC_WAKEUP, cal.getTimeInMillis(), AlarmManager.INTERVAL_DAY, pi);
    }
}
