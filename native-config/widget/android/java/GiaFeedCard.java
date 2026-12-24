package com.giafamily.gia;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.Context;
import android.content.SharedPreferences;
import android.graphics.drawable.Icon;
import android.os.Build;
import android.service.notification.StatusBarNotification;
import android.text.format.DateUtils;

import org.json.JSONArray;
import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/**
 * 수유 중에 잠금화면·알림줄에 떠 있는 카드. 배달 앱의 '배달 중'처럼 시간이 저절로 올라가고, 폰을 열지 않고 쪽 바꾸기 · 멈춤 · 끝을 누를 수 있음.
 *
 * - 위젯(GiaWidget)이 갖고 있는 상태를 그대로 보여주고, 누름도 위젯과 같은 길로 보냄. 위젯을 안 붙였어도 뜸
 * - 안드로이드 16부터 있는 '실시간 업데이트'로 신청함: 받아 주는 휴대폰에서는 상태줄 알약·잠금화면 아래 칸(갤럭시 나우 바)에도 뜸. 아니면 보통 알림으로 보임
 * - 엄마·아빠에게만. 잠금화면은 남이 볼 수 있어 아기 이름은 안 씀(둘 이상이면 첫째·둘째)
 * - 밀어서 치우면 그 수유가 끝날 때까지 다시 띄우지 않음
 */
final class GiaFeedCard {
    private static final String CHANNEL = "gia_feed_now";
    private static final int ID = 7301;
    private static final long MAX_MS = 3 * 60 * 60_000L;   // 이보다 오래 켜져 있으면 끄는 걸 잊은 것
    private static final String[] NTH = {"첫째", "둘째", "셋째", "넷째", "다섯째"};

    private GiaFeedCard() {}

    /** 지금 상태에 맞게 띄우거나 바꾸거나 치움. s = 화면에 그릴 상태(없으면 치움). 떠 있어야 하면 true */
    static boolean sync(Context c, JSONObject s) {
        if (Build.VERSION.SDK_INT < 26) return false;
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return false;
        SharedPreferences p = GiaWidget.prefs(c);
        JSONObject t = s == null ? null : s.optJSONObject("timer"), can = s == null ? null : s.optJSONObject("can");
        long now = System.currentTimeMillis(), start = t == null ? 0 : t.optLong("start");
        if (start <= 0 || now - start > MAX_MS || can == null || !can.optBoolean("sleep")) {
            nm.cancel(ID);
            if (p.contains("card") || p.contains("card_off")) p.edit().remove("card").remove("card_off").apply();
            return false;
        }
        if (Math.abs(p.getLong("card_off", 0) - start) < 5000) return true;   // 이 수유의 카드는 치웠음 (누른 폰과 서버의 시각이 조금 다를 수 있어 5초까지 같은 것으로 봄)

        String side = t.isNull("side") ? "" : t.optString("side");
        boolean quick = p.getBoolean("quick", false);
        long base = side.isEmpty() ? 0 : t.optLong("sideAt", now) - t.optLong(side) * 1000;   // 이 쪽으로 먹이기 시작한 셈 치는 시각 → 시계가 앱의 동그라미와 같은 숫자로 올라감
        String who = nth(s);
        String title = (side.isEmpty() ? "수유 잠깐 멈춤" : name(side) + " 먹이는 중") + (who.isEmpty() ? "" : " · " + who);
        StringBuilder sub = new StringBuilder();
        for (String k : new String[]{"L", "R", "B"}) {
            long sec = t.optLong(k);
            if (k.equals(side) || sec < 1) continue;
            sub.append(name(k)).append(' ').append(DateUtils.formatElapsedTime(sec)).append(" · ");
        }
        sub.append(new SimpleDateFormat("a h:mm", Locale.KOREAN).format(new Date(start))).append("에 시작");

        String key = title + '|' + sub + '|' + base / 2000 + '|' + quick;
        if (key.equals(p.getString("card", "")) && showing(nm)) return true;   // 바뀐 것이 없음: 다시 띄우지 않음

        NotificationChannel ch = new NotificationChannel(CHANNEL, "수유 중", NotificationManager.IMPORTANCE_DEFAULT);   // 소리는 없지만 잠금화면에는 보이게
        ch.setDescription("수유 타이머가 도는 동안 잠금화면에 시간과 단추를 보여 줘요");
        ch.setSound(null, null);
        ch.enableVibration(false);
        ch.setShowBadge(false);
        ch.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        nm.createNotificationChannel(ch);

        Notification.Builder b = new Notification.Builder(c, CHANNEL)
                .setSmallIcon(R.drawable.gia_feed_small).setColor(c.getColor(p.getBoolean("boy", false) ? R.color.gia_widget_accent_boy : R.color.gia_widget_accent))
                .setContentTitle(title).setContentText(sub).setOngoing(true).setOnlyAlertOnce(true).setCategory("stopwatch")
                .setVisibility(Notification.VISIBILITY_PUBLIC).setLocalOnly(true).setTimeoutAfter(MAX_MS - (now - start))
                .setContentIntent(GiaWidget.openApp(c)).setDeleteIntent(GiaWidget.action(c, GiaWidget.ACT_CARD_OFF, "card"));
        if (side.isEmpty()) b.setShowWhen(false);
        else b.setShowWhen(true).setWhen(base).setUsesChronometer(true);
        if (quick) {
            if (!"L".equals(side)) b.addAction(btn(c, side.isEmpty() ? "왼쪽" : "왼쪽으로", "L"));
            if (!"R".equals(side)) b.addAction(btn(c, side.isEmpty() ? "오른쪽" : "오른쪽으로", "R"));
            if ("L".equals(side) || "R".equals(side)) b.addAction(btn(c, "멈춤", side));   // 돌던 쪽을 또 누르면 멈춤
            b.addAction(btn(c, "끝 · 저장", "stop"));
        }
        b.getExtras().putBoolean("android.requestPromotedOngoing", true);   // 안드로이드 16 '실시간 업데이트' 신청 (NotificationCompat.EXTRA_REQUEST_PROMOTED_ONGOING 과 같은 값)
        try {
            nm.notify(ID, b.build());
            p.edit().putString("card", key).apply();
        } catch (Exception ignored) {   // 알림을 막아 둔 휴대폰
        }
        return true;
    }

    /** 밀어서 치움 */
    static void off(Context c) {
        SharedPreferences p = GiaWidget.prefs(c);
        long start = GiaWidget.timerStart(c);
        p.edit().putLong("card_off", start).remove("card").apply();
    }

    private static boolean showing(NotificationManager nm) {
        try {
            for (StatusBarNotification n : nm.getActiveNotifications()) if (n.getId() == ID) return true;
        } catch (Exception ignored) {
        }
        return false;
    }

    private static Notification.Action btn(Context c, String t, String kind) {
        return new Notification.Action.Builder((Icon) null, t, GiaWidget.action(c, GiaWidget.ACT_TAP, kind)).build();
    }

    private static String name(String k) {
        return "L".equals(k) ? "왼쪽" : "R".equals(k) ? "오른쪽" : "젖병";
    }

    private static String nth(JSONObject s) {
        JSONArray l = s.optJSONArray("babies");
        JSONObject b = s.optJSONObject("baby");
        if (l == null || l.length() < 2 || b == null) return "";
        for (int i = 0; i < l.length() && i < NTH.length; i++) if (b.optString("id").equals(l.optJSONObject(i).optString("id"))) return NTH[i];
        return "";
    }
}
