package com.parlourdiary.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.text.DecimalFormat;
import java.util.ArrayList;
import java.util.List;

/**
 * Runs once a day (and after the phone restarts, to re-create the alarm).
 * Reads the app's saved data and posts one notification listing low-stock products.
 */
public class StockAlarmReceiver extends BroadcastReceiver {

    static final String ACTION_CHECK = "com.parlourdiary.app.CHECK_STOCK";

    @Override
    public void onReceive(Context c, Intent intent) {
        String action = intent.getAction();
        if (Intent.ACTION_BOOT_COMPLETED.equals(action) || Intent.ACTION_MY_PACKAGE_REPLACED.equals(action)) {
            Notifier.schedule(c);
            return;
        }
        if (!ACTION_CHECK.equals(action)) return;
        try {
            File f = new File(c.getFilesDir(), "data.json");
            if (!f.exists()) return;
            ByteArrayOutputStream bos = new ByteArrayOutputStream();
            try (FileInputStream in = new FileInputStream(f)) {
                byte[] buf = new byte[16384];
                int n;
                while ((n = in.read(buf)) > 0) bos.write(buf, 0, n);
            }
            JSONObject db = new JSONObject(bos.toString("UTF-8"));
            JSONObject settings = db.optJSONObject("settings");
            if (settings != null && (!settings.optBoolean("lowNotify", true) || !settings.optBoolean("dailyNotify", true))) return;
            boolean hindi = settings != null && "hi".equals(settings.optString("lang"));

            JSONArray products = db.optJSONArray("products");
            if (products == null) return;
            DecimalFormat df = new DecimalFormat("0.##");
            List<String> lines = new ArrayList<>();
            int out = 0;
            for (int i = 0; i < products.length(); i++) {
                JSONObject p = products.getJSONObject(i);
                double stock = p.optDouble("stock", 0), low = p.optDouble("low", 0);
                if (stock > low) continue;
                if (stock <= 0) out++;
                String name = p.optString("name");
                lines.add(stock <= 0
                        ? (hindi ? name + ": ख़त्म" : name + ": finished")
                        : (hindi ? name + ": " + df.format(stock) + " बचे" : name + ": " + df.format(stock) + " left"));
            }
            if (lines.isEmpty()) return;

            String title = hindi
                    ? lines.size() + " सामान ख़त्म होने वाले हैं"
                    : lines.size() + (lines.size() == 1 ? " product is" : " products are") + " running low";
            if (out > 0 && hindi) title += " (" + out + " ख़त्म)";
            else if (out > 0) title += " (" + out + " finished)";
            String text = lines.size() == 1 ? lines.get(0) : String.join(", ", lines);
            Notifier.post(c, Notifier.DAILY_ID, title, text, lines);
        } catch (Exception ignored) { }
    }
}
