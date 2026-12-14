package com.tchaikop.familycal;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.os.Handler;
import android.os.Looper;
import android.text.Html;
import android.widget.RemoteViews;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.Date;
import java.util.List;
import java.util.Locale;
import java.util.concurrent.Executors;

public class FamilyCalWidget extends AppWidgetProvider {

    private static final String ACTION_REFRESH = "com.tchaikop.familycal.ACTION_REFRESH";
    private static final String FIRESTORE_URL =
            "https://firestore.googleapis.com/v1/projects/tchaikop-geunhee-cal/databases/(default)/documents/schedules?pageSize=100";

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        for (int appWidgetId : appWidgetIds) {
            updateAppWidget(context, appWidgetManager, appWidgetId);
        }
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        super.onReceive(context, intent);
        if (ACTION_REFRESH.equals(intent.getAction())) {
            AppWidgetManager manager = AppWidgetManager.getInstance(context);
            int[] ids = manager.getAppWidgetIds(new ComponentName(context, FamilyCalWidget.class));
            onUpdate(context, manager, ids);
        }
    }

    static void updateAppWidget(Context context, AppWidgetManager appWidgetManager, int appWidgetId) {
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_family_cal);

        Intent openAppIntent = new Intent(context, MainActivity.class);
        PendingIntent openPending = PendingIntent.getActivity(
                context, 0, openAppIntent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        views.setOnClickPendingIntent(R.id.widget_body, openPending);

        Intent refreshIntent = new Intent(context, FamilyCalWidget.class);
        refreshIntent.setAction(ACTION_REFRESH);
        PendingIntent refreshPending = PendingIntent.getBroadcast(
                context, 1, refreshIntent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        views.setOnClickPendingIntent(R.id.widget_refresh, refreshPending);

        appWidgetManager.updateAppWidget(appWidgetId, views);

        Executors.newSingleThreadExecutor().execute(() -> {
            String htmlResult = fetchSchedulesHtml();
            new Handler(Looper.getMainLooper()).post(() -> {
                views.setTextViewText(R.id.widget_body, Html.fromHtml(htmlResult, Html.FROM_HTML_MODE_LEGACY));
                appWidgetManager.updateAppWidget(appWidgetId, views);
            });
        });
    }

    private static String fetchSchedulesHtml() {
        try {
            URL url = new URL(FIRESTORE_URL);
            HttpURLConnection conn = (HttpURLConnection) url.openConnection();
            conn.setRequestMethod("GET");
            conn.setConnectTimeout(5000);
            conn.setReadTimeout(5000);

            BufferedReader reader = new BufferedReader(new InputStreamReader(conn.getInputStream(), "UTF-8"));
            StringBuilder sb = new StringBuilder();
            String line;
            while ((line = reader.readLine()) != null) sb.append(line);
            reader.close();

            JSONObject json = new JSONObject(sb.toString());
            if (!json.has("documents")) {
                return "등록된 일정이 없습니다. 터치해서 일정을 추가하세요!";
            }

            String todayStr = new SimpleDateFormat("yyyy-MM-dd", Locale.KOREA).format(new Date());
            JSONArray docs = json.getJSONArray("documents");
            List<String[]> items = new ArrayList<>();

            for (int i = 0; i < docs.length(); i++) {
                JSONObject fields = docs.getJSONObject(i).getJSONObject("fields");
                String date = fields.getJSONObject("date").getString("stringValue");
                String owner = fields.getJSONObject("owner").getString("stringValue");
                String title = fields.getJSONObject("title").getString("stringValue");
                if (date.compareTo(todayStr) >= 0) {
                    items.add(new String[]{date, owner, title});
                }
            }

            if (items.isEmpty()) {
                return "오늘 이후 예정된 일정이 없습니다 ✨";
            }

            Collections.sort(items, Comparator.comparing(a -> a[0]));

            StringBuilder html = new StringBuilder();
            int limit = Math.min(items.size(), 5);
            for (int i = 0; i < limit; i++) {
                String[] item = items.get(i);
                String shortDate = item[0].substring(5);
                String badge;
                if ("tchaikop".equals(item[1])) {
                    badge = "<font color='#2563EB'><b>● [차이콥]</b></font>";
                } else if ("geunhee".equals(item[1])) {
                    badge = "<font color='#EC4899'><b>● [김근희]</b></font>";
                } else {
                    badge = "<font color='#7C3AED'><b>★ [공동]</b></font>";
                }
                html.append(badge)
                    .append(" <font color='#64748B'>").append(shortDate).append("</font> ")
                    .append("<b>").append(item[2]).append("</b><br/>");
            }
            return html.toString();
        } catch (Exception e) {
            return "일정 동기화 대기 중 (터치하여 앱 열기)";
        }
    }
}
