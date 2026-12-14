const fs = require("fs");
const path = require("path");

function writeFile(relPath, content) {
  const fullPath = path.join(__dirname, relPath);
  fs.mkdirSync(path.dirname(fullPath), { recursive: true });
  fs.writeFileSync(fullPath, content, "utf8");
  console.log("생성 완료:", relPath);
}

// 1. 7열 전체 달력 격자 위젯 레이아웃 XML
const daysHeaderXml = ["일", "월", "화", "수", "목", "금", "토"]
  .map((d, i) => {
    const color = i === 0 ? "#EF4444" : i === 6 ? "#2563EB" : "#475569";
    return `<TextView android:layout_width="0dp" android:layout_height="wrap_content" android:layout_weight="1" android:gravity="center" android:text="${d}" android:textColor="${color}" android:textSize="11sp" android:textStyle="bold" />`;
  })
  .join("\n        ");

let gridRowsXml = "";
for (let r = 0; r < 6; r++) {
  gridRowsXml += `    <LinearLayout android:layout_width="match_parent" android:layout_height="0dp" android:layout_weight="1" android:orientation="horizontal">\n`;
  for (let c = 0; c < 7; c++) {
    const idx = r * 7 + c;
    gridRowsXml += `        <TextView android:id="@+id/cell_${idx}" android:layout_width="0dp" android:layout_height="match_parent" android:layout_weight="1" android:padding="2dp" android:textSize="9sp" android:maxLines="4" android:ellipsize="end" android:background="#FFFFFF" />\n`;
  }
  gridRowsXml += `    </LinearLayout>\n`;
}

writeFile(
  "android/app/src/main/res/layout/widget_family_cal.xml",
  `<?xml version="1.0" encoding="utf-8"?>
<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"
    android:id="@+id/widget_root"
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    android:background="#F8FAFC"
    android:orientation="vertical"
    android:padding="8dp">

    <LinearLayout
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:orientation="horizontal"
        android:gravity="center_vertical"
        android:paddingBottom="4dp">

        <TextView
            android:id="@+id/btn_prev_month"
            android:layout_width="32dp"
            android:layout_height="28dp"
            android:gravity="center"
            android:background="#E2E8F0"
            android:text="◀"
            android:textColor="#1E293B"
            android:textSize="12sp"
            android:textStyle="bold" />

        <TextView
            android:id="@+id/widget_month_title"
            android:layout_width="0dp"
            android:layout_height="wrap_content"
            android:layout_weight="1"
            android:gravity="center"
            android:text="2026년 12월"
            android:textColor="#0F172A"
            android:textSize="15sp"
            android:textStyle="bold" />

        <TextView
            android:id="@+id/btn_today"
            android:layout_width="wrap_content"
            android:layout_height="28dp"
            android:gravity="center"
            android:background="#DBEAFE"
            android:paddingLeft="8dp"
            android:paddingRight="8dp"
            android:layout_marginRight="4dp"
            android:text="오늘"
            android:textColor="#1D4ED8"
            android:textSize="11sp"
            android:textStyle="bold" />

        <TextView
            android:id="@+id/btn_refresh"
            android:layout_width="wrap_content"
            android:layout_height="28dp"
            android:gravity="center"
            android:background="#E2E8F0"
            android:paddingLeft="8dp"
            android:paddingRight="8dp"
            android:layout_marginRight="4dp"
            android:text="↻"
            android:textColor="#334155"
            android:textSize="13sp"
            android:textStyle="bold" />

        <TextView
            android:id="@+id/btn_next_month"
            android:layout_width="32dp"
            android:layout_height="28dp"
            android:gravity="center"
            android:background="#E2E8F0"
            android:text="▶"
            android:textColor="#1E293B"
            android:textSize="12sp"
            android:textStyle="bold" />
    </LinearLayout>

    <LinearLayout
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:orientation="horizontal"
        android:paddingBottom="2dp">
        ${daysHeaderXml}
    </LinearLayout>

    <LinearLayout
        android:id="@+id/calendar_grid_container"
        android:layout_width="match_parent"
        android:layout_height="0dp"
        android:layout_weight="1"
        android:background="#CBD5E1"
        android:padding="1dp"
        android:orientation="vertical">
${gridRowsXml}    </LinearLayout>
</LinearLayout>
`
);

// 2. 위젯 크기 설정 XML (4x4 기본 권장)
writeFile(
  "android/app/src/main/res/xml/family_cal_widget_info.xml",
  `<?xml version="1.0" encoding="utf-8"?>
<appwidget-provider xmlns:android="http://schemas.android.com/apk/res/android"
    android:initialLayout="@layout/widget_family_cal"
    android:minWidth="280dp"
    android:minHeight="280dp"
    android:resizeMode="horizontal|vertical"
    android:updatePeriodMillis="1800000"
    android:widgetCategory="home_screen" />
`
);

// 3. 7열 달력 렌더링 + 월 이동 + Firestore 실시간 동기화 Java 코드
writeFile(
  "android/app/src/main/java/com/tchaikop/familycal/FamilyCalWidget.java",
  `package com.tchaikop.familycal;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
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
import java.util.ArrayList;
import java.util.Calendar;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.Executors;

public class FamilyCalWidget extends AppWidgetProvider {

    private static final String ACTION_REFRESH = "com.tchaikop.familycal.ACTION_REFRESH";
    private static final String ACTION_PREV = "com.tchaikop.familycal.ACTION_PREV";
    private static final String ACTION_NEXT = "com.tchaikop.familycal.ACTION_NEXT";
    private static final String ACTION_TODAY = "com.tchaikop.familycal.ACTION_TODAY";
    private static final String PREFS_NAME = "FamilyCalWidgetPrefs";
    private static final String FIRESTORE_URL =
            "https://firestore.googleapis.com/v1/projects/tchaikop-geunhee-cal/databases/(default)/documents/schedules?pageSize=300";

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        for (int appWidgetId : appWidgetIds) {
            updateAppWidget(context, appWidgetManager, appWidgetId);
        }
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        super.onReceive(context, intent);
        String action = intent.getAction();
        if (ACTION_REFRESH.equals(action) || ACTION_PREV.equals(action) || ACTION_NEXT.equals(action) || ACTION_TODAY.equals(action)) {
            SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            int offset = prefs.getInt("month_offset", 0);
            if (ACTION_PREV.equals(action)) offset--;
            else if (ACTION_NEXT.equals(action)) offset++;
            else if (ACTION_TODAY.equals(action)) offset = 0;
            prefs.edit().putInt("month_offset", offset).apply();

            AppWidgetManager manager = AppWidgetManager.getInstance(context);
            int[] ids = manager.getAppWidgetIds(new ComponentName(context, FamilyCalWidget.class));
            onUpdate(context, manager, ids);
        }
    }

    static void updateAppWidget(Context context, AppWidgetManager appWidgetManager, int appWidgetId) {
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_family_cal);

        setBroadcastClick(context, views, R.id.btn_prev_month, ACTION_PREV, 1);
        setBroadcastClick(context, views, R.id.btn_next_month, ACTION_NEXT, 2);
        setBroadcastClick(context, views, R.id.btn_today, ACTION_TODAY, 3);
        setBroadcastClick(context, views, R.id.btn_refresh, ACTION_REFRESH, 4);

        Intent openAppIntent = new Intent(context, MainActivity.class);
        PendingIntent openPending = PendingIntent.getActivity(
                context, 0, openAppIntent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        views.setOnClickPendingIntent(R.id.widget_month_title, openPending);

        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        int offset = prefs.getInt("month_offset", 0);

        Calendar todayCal = Calendar.getInstance(Locale.KOREA);
        int todayYear = todayCal.get(Calendar.YEAR);
        int todayMonth = todayCal.get(Calendar.MONTH);
        int todayDay = todayCal.get(Calendar.DAY_OF_MONTH);

        Calendar targetCal = (Calendar) todayCal.clone();
        targetCal.set(Calendar.DAY_OF_MONTH, 1);
        targetCal.add(Calendar.MONTH, offset);

        int year = targetCal.get(Calendar.YEAR);
        int month = targetCal.get(Calendar.MONTH);
        int firstDayOfWeek = targetCal.get(Calendar.DAY_OF_WEEK) - 1;
        int daysInMonth = targetCal.getActualMaximum(Calendar.DAY_OF_MONTH);

        views.setTextViewText(R.id.widget_month_title, year + "년 " + (month + 1) + "월");

        renderGrid(context, views, year, month, firstDayOfWeek, daysInMonth, todayYear, todayMonth, todayDay, new HashMap<>(), openPending);
        appWidgetManager.updateAppWidget(appWidgetId, views);

        Executors.newSingleThreadExecutor().execute(() -> {
            Map<String, List<String[]>> scheduleMap = fetchScheduleMap();
            new Handler(Looper.getMainLooper()).post(() -> {
                renderGrid(context, views, year, month, firstDayOfWeek, daysInMonth, todayYear, todayMonth, todayDay, scheduleMap, openPending);
                appWidgetManager.updateAppWidget(appWidgetId, views);
            });
        });
    }

    private static void setBroadcastClick(Context context, RemoteViews views, int viewId, String action, int reqCode) {
        Intent intent = new Intent(context, FamilyCalWidget.class);
        intent.setAction(action);
        PendingIntent pi = PendingIntent.getBroadcast(
                context, reqCode, intent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        views.setOnClickPendingIntent(viewId, pi);
    }

    private static void renderGrid(Context context, RemoteViews views, int year, int month,
                                   int firstDayOfWeek, int daysInMonth,
                                   int todayYear, int todayMonth, int todayDay,
                                   Map<String, List<String[]>> scheduleMap, PendingIntent openPending) {
        for (int i = 0; i < 42; i++) {
            int cellId = context.getResources().getIdentifier("cell_" + i, "id", context.getPackageName());
            if (cellId == 0) continue;
            views.setOnClickPendingIntent(cellId, openPending);

            int dayNum = i - firstDayOfWeek + 1;
            if (dayNum < 1 || dayNum > daysInMonth) {
                views.setTextViewText(cellId, "");
                views.setInt(cellId, "setBackgroundColor", Color.parseColor("#F1F5F9"));
                continue;
            }

            boolean isToday = (year == todayYear && month == todayMonth && dayNum == todayDay);
            int col = i % 7;
            String dayColor = col == 0 ? "#EF4444" : col == 6 ? "#2563EB" : "#1E293B";

            String dateKey = String.format(Locale.US, "%04d-%02d-%02d", year, month + 1, dayNum);
            List<String[]> events = scheduleMap.get(dateKey);

            boolean hasJoint = false;
            StringBuilder html = new StringBuilder();
            if (isToday) {
                html.append("<font color='#1D4ED8'><b>[").append(dayNum).append("]</b></font>");
            } else {
                html.append("<font color='").append(dayColor).append("'><b>").append(dayNum).append("</b></font>");
            }

            if (events != null) {
                for (String[] ev : events) {
                    String owner = ev[0];
                    String title = ev[1];
                    String color = "#7C3AED";
                    if ("tchaikop".equals(owner)) color = "#2563EB";
                    else if ("geunhee".equals(owner)) color = "#EC4899";
                    else hasJoint = true;

                    html.append("<br/><font color='").append(color).append("'>■").append(title).append("</font>");
                }
            }

            int bgColor = isToday ? Color.parseColor("#DBEAFE")
                    : hasJoint ? Color.parseColor("#F3E8FF")
                    : Color.parseColor("#FFFFFF");
            views.setInt(cellId, "setBackgroundColor", bgColor);
            views.setTextViewText(cellId, Html.fromHtml(html.toString(), Html.FROM_HTML_MODE_LEGACY));
        }
    }

    private static Map<String, List<String[]>> fetchScheduleMap() {
        Map<String, List<String[]>> map = new HashMap<>();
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
            if (!json.has("documents")) return map;

            JSONArray docs = json.getJSONArray("documents");
            for (int i = 0; i < docs.length(); i++) {
                JSONObject fields = docs.getJSONObject(i).getJSONObject("fields");
                String date = fields.getJSONObject("date").getString("stringValue");
                String owner = fields.getJSONObject("owner").getString("stringValue");
                String title = fields.getJSONObject("title").getString("stringValue");

                map.computeIfAbsent(date, k -> new ArrayList<>()).add(new String[]{owner, title});
            }
        } catch (Exception ignored) {
        }
        return map;
    }
}
`
);

// 4. AndroidManifest.xml 에 월 이동 액션 추가
const manifestPath = path.join(__dirname, "android/app/src/main/AndroidManifest.xml");
let manifest = fs.readFileSync(manifestPath, "utf8");
manifest = manifest.replace(/<receiver[\s\S]*?<\/receiver>/, "");
const receiverXml = `        <receiver
            android:name=".FamilyCalWidget"
            android:exported="true">
            <intent-filter>
                <action android:name="android.appwidget.action.APPWIDGET_UPDATE" />
                <action android:name="com.tchaikop.familycal.ACTION_REFRESH" />
                <action android:name="com.tchaikop.familycal.ACTION_PREV" />
                <action android:name="com.tchaikop.familycal.ACTION_NEXT" />
                <action android:name="com.tchaikop.familycal.ACTION_TODAY" />
            </intent-filter>
            <meta-data
                android:name="android.appwidget.provider"
                android:resource="@xml/family_cal_widget_info" />
        </receiver>
    </application>`;
manifest = manifest.replace("</application>", receiverXml);
fs.writeFileSync(manifestPath, manifest, "utf8");
console.log("전체 달력 위젯 세팅 완료!");
