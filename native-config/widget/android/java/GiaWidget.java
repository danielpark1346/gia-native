package com.giafamily.gia;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.app.job.JobInfo;
import android.app.job.JobScheduler;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Network;
import android.net.Uri;
import android.os.Build;
import android.os.SystemClock;
import android.view.View;
import android.widget.RemoteViews;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import java.util.UUID;

/**
 * 홈 화면 위젯의 저장 · 서버 호출 · 그리기.
 *
 * - 앱(GiaWidgetPlugin)이 "누구의 어떤 아기를 보여줄지"를 저장해 주면, 위젯은 그 기기용 열쇠로 서버 함수 세 개만 부름
 *   (widget_state 보기 / widget_tap 누름 / widget_undo 되돌리기). 로그인 정보는 쓰지 않음.
 * - 서버가 준 상태(JSON)를 그대로 저장해 두고, '몇 분 전' 글만 1분마다 다시 그림(서버는 안 부름).
 * - 시각은 모두 1970년부터의 밀리초.
 * - 안드로이드 15부터는 앱이 뒤에 있을 때 그냥 인터넷을 쓰면 막힘(UnknownHostException). 그래서 누름은 줄(queue)에 적어 두고
 *   '작업'(GiaWidgetJob)으로 보냄. 1분 안에 못 보내면 버리고 알려줌(나중에 엉뚱한 시각으로 기록되지 않게).
 */
final class GiaWidget {
    static final String ACT_TAP = "com.giafamily.gia.widget.TAP";
    static final String ACT_UNDO = "com.giafamily.gia.widget.UNDO";
    static final String ACT_TICK = "com.giafamily.gia.widget.TICK";
    static final String ACT_REFRESH = "com.giafamily.gia.widget.REFRESH";

    private static final String PREFS = "gia_widget";
    private static final long MIN = 60_000L;
    private static final long STALE_MS = 10 * MIN;    // 이보다 오래된 상태면 다시 받음
    private static final long UNDO_MS = 75_000L;      // 되돌리기 단추를 보여주는 시간(서버는 10초~1분 뒤에 확정)
    private static final long QUEUE_MS = 60_000L;     // 누른 뒤 이 시간 안에 못 보내면 버림
    private static final int JOB_FETCH = 7101, JOB_SEND = 7110;
    private static final Object LOCK = new Object();

    private GiaWidget() {}

    static SharedPreferences prefs(Context c) {
        return c.getApplicationContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    static int[] ids(Context c) {
        return AppWidgetManager.getInstance(c).getAppWidgetIds(new ComponentName(c, GiaWidgetProvider.class));
    }

    /** 잠금화면용 위젯 */
    static int[] lockIds(Context c) {
        return AppWidgetManager.getInstance(c).getAppWidgetIds(new ComponentName(c, GiaLockWidgetProvider.class));
    }

    // ───────── 설정 (앱이 저장) ─────────

    static void saveConfig(Context c, String url, String key, String token, String baby, boolean quick, String name, boolean boy) {
        SharedPreferences p = prefs(c);
        boolean other = !token.equals(p.getString("token", "")) || !baby.equals(p.getString("baby", ""));
        SharedPreferences.Editor e = p.edit()
                .putString("url", url).putString("key", key).putString("token", token).putString("baby", baby)
                .putBoolean("quick", quick).putString("name", name).putBoolean("boy", boy).remove("dead");
        if (other) e.remove("state").remove("state_at").remove("msg").remove("undo_at").remove("queue");   // 다른 사람·다른 아기 것이 남지 않게
        e.commit();
    }

    static void clearConfig(Context c) {
        prefs(c).edit().clear().commit();
    }

    // ───────── 서버 ─────────

    /** 서버 함수 호출. 연결이 안 되면 null */
    private static JSONObject rpc(Context c, Network net, String fn, JSONObject body) {
        SharedPreferences p = prefs(c);
        String url = p.getString("url", ""), key = p.getString("key", ""), token = p.getString("token", "");
        if (url.isEmpty() || token.isEmpty()) return null;
        HttpURLConnection h = null;
        try {
            JSONObject b = body == null ? new JSONObject() : body;
            b.put("p_token", token);
            String baby = babyId(p);
            if (!baby.isEmpty()) b.put("p_baby", baby);
            URL u = new URL(url + "/rest/v1/rpc/" + fn);
            h = (HttpURLConnection) (net != null ? net.openConnection(u) : u.openConnection());
            h.setConnectTimeout(6000);
            h.setReadTimeout(8000);
            h.setRequestMethod("POST");
            h.setDoOutput(true);
            h.setRequestProperty("Content-Type", "application/json");
            h.setRequestProperty("apikey", key);
            h.setRequestProperty("Authorization", "Bearer " + key);
            OutputStream os = h.getOutputStream();
            os.write(b.toString().getBytes(StandardCharsets.UTF_8));
            os.close();
            int code = h.getResponseCode();
            if (code < 200 || code >= 300) return null;
            InputStream is = h.getInputStream();
            ByteArrayOutputStream buf = new ByteArrayOutputStream();
            byte[] chunk = new byte[4096];
            int n;
            while ((n = is.read(chunk)) > 0) buf.write(chunk, 0, n);
            is.close();
            return new JSONObject(new String(buf.toByteArray(), StandardCharsets.UTF_8));
        } catch (Exception e) {
            return null;
        } finally {
            if (h != null) h.disconnect();
        }
    }

    private static String babyId(SharedPreferences p) {
        String b = p.getString("baby", "");
        if (!b.isEmpty()) return b;
        JSONObject s = state(p);
        JSONObject baby = s == null ? null : s.optJSONObject("baby");
        return baby == null ? "" : baby.optString("id", "");
    }

    private static JSONObject state(SharedPreferences p) {
        String s = p.getString("state", "");
        if (s.isEmpty()) return null;
        try {
            return new JSONObject(s);
        } catch (Exception e) {
            return null;
        }
    }

    /** 서버 답을 저장. 열쇠가 더는 안 통하면(나가기·가족에서 빠짐) 기록을 지우고 가림 */
    private static boolean keep(SharedPreferences.Editor e, JSONObject r) {
        if (r == null) return false;
        if (r.optBoolean("ok")) {
            e.putString("state", r.toString()).putLong("state_at", System.currentTimeMillis()).remove("dead");
            return true;
        }
        if ("token".equals(r.optString("why"))) e.remove("state").remove("state_at").remove("msg").putBoolean("dead", true);
        return false;
    }

    /** 새로 받기 (다른 스레드에서 부름) */
    static void fetch(Context c, Network net) {
        SharedPreferences p = prefs(c);
        if (p.getString("token", "").isEmpty()) return;
        SharedPreferences.Editor e = p.edit();
        keep(e, rpc(c, net, "widget_state", null));
        e.commit();
    }

    // ───────── 누름을 줄에 적고 보내기 ─────────

    /** 칸을 누름: kind = feed · sleep · diaper */
    static void tap(Context c, String kind) {
        SharedPreferences p = prefs(c);
        JSONObject s = state(p);
        if (s == null || kind == null) return;
        String k = kind;
        if ("sleep".equals(kind)) {
            JSONObject sl = s.optJSONObject("sleep");
            k = sl != null && sl.optBoolean("on") ? "sleep_end" : "sleep_start";
        }
        synchronized (LOCK) {
            JSONArray q = queue(p);
            for (int i = 0; i < q.length(); i++) if (kind.equals(q.optJSONObject(i).optString("kind"))) return;   // 같은 칸을 보내는 중
            put(p, q, "tap", UUID.randomUUID().toString(), k, kind);
        }
        send(c);
    }

    /** 방금 누른 것을 되돌림 */
    static void undo(Context c) {
        SharedPreferences p = prefs(c);
        JSONObject s = state(p);
        JSONObject u = s == null ? null : s.optJSONObject("undo");
        if (u == null) return;
        synchronized (LOCK) {
            JSONArray q = queue(p);
            for (int i = 0; i < q.length(); i++) if ("undo".equals(q.optJSONObject(i).optString("op"))) return;
            put(p, q, "undo", u.optString("tap"), "", "undo");
        }
        send(c);
    }

    private static JSONArray queue(SharedPreferences p) {
        try {
            return new JSONArray(p.getString("queue", "[]"));
        } catch (Exception e) {
            return new JSONArray();
        }
    }

    private static void put(SharedPreferences p, JSONArray q, String op, String id, String k, String kind) {
        try {
            JSONObject o = new JSONObject();
            o.put("op", op);
            o.put("id", id);
            o.put("k", k);
            o.put("kind", kind);
            o.put("at", System.currentTimeMillis());
            q.put(o);
        } catch (Exception ignored) {
        }
        p.edit().putString("queue", q.toString()).commit();
    }

    /** 줄에서 하나 뺌 */
    private static void done(SharedPreferences p, String id) {
        synchronized (LOCK) {
            JSONArray q = queue(p), left = new JSONArray();
            for (int i = 0; i < q.length(); i++) {
                JSONObject o = q.optJSONObject(i);
                if (o != null && !id.equals(o.optString("id"))) left.put(o);
            }
            p.edit().putString("queue", left.toString()).commit();
        }
    }

    /** 누른 지 1분이 지나도록 못 보낸 것은 버리고 알려줌 */
    static void expire(Context c) {
        SharedPreferences p = prefs(c);
        synchronized (LOCK) {
            JSONArray q = queue(p), left = new JSONArray();
            long now = System.currentTimeMillis();
            for (int i = 0; i < q.length(); i++) {
                JSONObject o = q.optJSONObject(i);
                if (o != null && now - o.optLong("at") < QUEUE_MS) left.put(o);
            }
            if (left.length() == q.length()) return;
            p.edit().putString("queue", left.toString()).putString("msg", "연결이 안 돼서 못 남겼어요. 다시 눌러 주세요").putLong("msg_at", now).commit();
        }
    }

    /** 연결은 있다는데 서버에 닿지 않음: 줄을 비우고 바로 알려줌 */
    static void fail(Context c) {
        synchronized (LOCK) {
            prefs(c).edit().remove("queue").putString("msg", "연결이 안 돼서 못 남겼어요. 다시 눌러 주세요").putLong("msg_at", System.currentTimeMillis()).commit();
        }
    }

    /** 줄에 있는 것을 차례로 보냄 (다른 스레드에서 부름). 연결이 안 되면 false */
    static boolean drain(Context c, Network net) {
        SharedPreferences p = prefs(c);
        for (int guard = 0; guard < 10; guard++) {
            expire(c);
            JSONObject o;
            synchronized (LOCK) {
                o = queue(p).optJSONObject(0);
            }
            if (o == null) return true;
            String id = o.optString("id"), k = o.optString("k");
            boolean undo = "undo".equals(o.optString("op"));
            JSONObject r = null;
            try {
                JSONObject b = new JSONObject();
                b.put("p_tap", id);
                if (!undo) b.put("p_kind", k);
                r = rpc(c, net, undo ? "widget_undo" : "widget_tap", b);
                if (r == null) {
                    Thread.sleep(1200);
                    r = rpc(c, net, undo ? "widget_undo" : "widget_tap", b);   // 같은 번호로 한 번 더: 두 번 기록되지 않음
                }
            } catch (Exception ignored) {
            }
            if (r == null) return false;
            SharedPreferences.Editor e = p.edit().remove("undo_at");
            boolean ok = keep(e, r);
            String msg;
            if (undo) {
                msg = r.optBoolean("undone") ? "되돌렸어요" : "이미 기록됐어요. 앱에서 지울 수 있어요";
            } else if (ok && r.optBoolean("did")) {
                msg = ("feed".equals(k) ? "수유" : "diaper".equals(k) ? "기저귀" : "sleep_start".equals(k) ? "잠든 시각" : "깬 시각") + " 기록했어요";
                e.putLong("undo_at", System.currentTimeMillis());
            } else if (ok) {
                msg = "이미 기록돼 있어요";
            } else {
                String why = r.optString("why");
                msg = "role".equals(why) ? "기록 권한이 없어요" : "rate".equals(why) ? "잠시 뒤에 다시 눌러 주세요" : "Gia 앱을 한 번 열어 주세요";
            }
            e.putString("msg", msg).putLong("msg_at", System.currentTimeMillis()).commit();
            done(p, id);
            render(c);
            if (!undo) later(c, ACT_REFRESH, UNDO_MS + 5000);   // 되돌리기 시간이 지나면 새로 받아 단추를 치움
        }
        return true;
    }

    /** 줄에 있는 것을 보내는 작업을 지금 바로 돌림 */
    private static void send(Context c) {
        int slot = prefs(c).getInt("slot", 0);
        prefs(c).edit().putInt("slot", (slot + 1) % 20).commit();   // 번호가 같으면 돌고 있던 작업이 멈추므로 돌려 가며 씀
        schedule(c, JOB_SEND + slot, true);
    }

    /** 새로 받는 작업 */
    static void refresh(Context c) {
        JobScheduler js = (JobScheduler) c.getSystemService(Context.JOB_SCHEDULER_SERVICE);
        if (js != null && js.getPendingJob(JOB_FETCH) == null) schedule(c, JOB_FETCH, false);
    }

    private static void schedule(Context c, int id, boolean now) {
        JobScheduler js = (JobScheduler) c.getSystemService(Context.JOB_SCHEDULER_SERVICE);
        if (js == null) return;
        ComponentName svc = new ComponentName(c, GiaWidgetJob.class);
        if (now && Build.VERSION.SDK_INT >= 31) {
            try {
                if (js.schedule(new JobInfo.Builder(id, svc).setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).setExpedited(true).build()) == JobScheduler.RESULT_SUCCESS) return;
            } catch (Exception ignored) {
            }
        }
        try {   // 급한 작업을 다 썼거나 옛 안드로이드면 보통 작업으로
            js.schedule(new JobInfo.Builder(id, svc).setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).build());
        } catch (Exception ignored) {
        }
    }

    static boolean isFetch(int jobId) {
        return jobId == JOB_FETCH;
    }

    /** 1분마다: 글만 다시 그림. 상태가 오래됐으면 true(새로 받아야 함) */
    static boolean stale(Context c) {
        SharedPreferences p = prefs(c);
        return !p.getString("token", "").isEmpty() && System.currentTimeMillis() - p.getLong("state_at", 0) > STALE_MS;
    }

    // ───────── 그리기 ─────────

    static void render(Context c) {
        Context app = c.getApplicationContext();
        int[] ids = ids(app), lock = lockIds(app);
        if (ids.length == 0 && lock.length == 0) {
            cancel(app, ACT_TICK);
            cancel(app, ACT_REFRESH);
            return;
        }
        AppWidgetManager m = AppWidgetManager.getInstance(app);
        if (ids.length > 0) m.updateAppWidget(ids, build(app));
        if (lock.length > 0) m.updateAppWidget(lock, buildLock(app));
        later(app, ACT_TICK, MIN);
    }

    /** 잠금화면용: 보기만. 화면이 꺼진 동안엔 1분마다 다시 그리지 않으므로 '몇 분 전' 대신 시각을 보여줌. 남이 볼 수 있어 아기 이름은 안 씀 */
    private static RemoteViews buildLock(Context c) {
        SharedPreferences p = prefs(c);
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.gia_widget_lock);
        v.setOnClickPendingIntent(android.R.id.background, openApp(c));
        JSONObject s = p.getString("token", "").isEmpty() || p.getBoolean("dead", false) ? null : state(p);
        JSONObject feed = s == null ? null : s.optJSONObject("feed"), sleep = s == null ? null : s.optJSONObject("sleep");
        v.setTextViewText(R.id.gl_feed, s == null ? "Gia 앱을 열어 주세요" : "🍼 " + (feed == null ? "기록 없음" : clock(feed.optLong("at"))));
        String next = feed != null && feed.optLong("next", 0) > System.currentTimeMillis() - 3 * 60 * MIN ? "다음 " + clock(feed.optLong("next")) : "";
        v.setTextViewText(R.id.gl_next, next);
        v.setViewVisibility(R.id.gl_next, next.isEmpty() ? View.GONE : View.VISIBLE);
        v.setTextViewText(R.id.gl_sleep, sleep == null ? "" : sleep.optBoolean("on") ? "😴 " + clock(sleep.optLong("at")) + "부터" : "☀️ " + clock(sleep.optLong("at")) + " 깸");
        v.setViewVisibility(R.id.gl_sleep, sleep == null ? View.GONE : View.VISIBLE);
        return v;
    }

    private static String clock(long ms) {
        return new SimpleDateFormat("a h:mm", Locale.KOREAN).format(new Date(ms));
    }

    private static RemoteViews build(Context c) {
        SharedPreferences p = prefs(c);
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.gia_widget);
        PendingIntent open = openApp(c);
        v.setOnClickPendingIntent(android.R.id.background, open);

        boolean has = !p.getString("token", "").isEmpty(), dead = p.getBoolean("dead", false);
        JSONObject s = state(p);
        if (!has || dead || s == null) {
            v.setViewVisibility(R.id.gw_main, View.GONE);
            v.setViewVisibility(R.id.gw_empty, View.VISIBLE);
            v.setTextViewText(R.id.gw_empty, !has ? "Gia 앱을 열면 위젯이 켜져요" : dead ? "Gia 앱에서 위젯을 다시 켜 주세요" : "기록을 불러오는 중이에요");
            v.setOnClickPendingIntent(R.id.gw_empty, open);
            return v;
        }
        v.setViewVisibility(R.id.gw_main, View.VISIBLE);
        v.setViewVisibility(R.id.gw_empty, View.GONE);

        long now = System.currentTimeMillis();
        boolean quick = p.getBoolean("quick", false);
        int accent = c.getColor(p.getBoolean("boy", false) ? R.color.gia_widget_accent_boy : R.color.gia_widget_accent);
        int subColor = c.getColor(R.color.gia_widget_sub);
        JSONObject baby = s.optJSONObject("baby"), can = s.optJSONObject("can");
        JSONObject feed = s.optJSONObject("feed"), sleep = s.optJSONObject("sleep"), diaper = s.optJSONObject("diaper");
        boolean sleeping = sleep != null && sleep.optBoolean("on");
        boolean canFeed = quick && can != null && can.optBoolean("feed");
        boolean canSleep = quick && can != null && can.optBoolean("sleep");
        boolean canDiaper = quick && can != null && can.optBoolean("diaper");
        String busy = ",";
        JSONArray q = queue(p);
        for (int i = 0; i < q.length(); i++) if (now - q.optJSONObject(i).optLong("at") < QUEUE_MS) busy += q.optJSONObject(i).optString("kind") + ",";

        String name = baby == null ? "" : baby.optString("name", "");
        v.setTextViewText(R.id.gw_name, name.isEmpty() ? p.getString("name", "Gia") : name);

        // 머리줄 오른쪽: 방금 한 일 → 없으면 다음 수유까지 남은 시간
        String msg = now - p.getLong("msg_at", 0) < UNDO_MS ? p.getString("msg", "") : "";
        String sub = busy.contains(",undo,") ? "되돌리는 중…" : msg;
        boolean hot = false;
        if (sub.isEmpty() && feed != null && feed.optLong("next", 0) > 0 && !sleeping) {
            long left = feed.optLong("next") - now;
            if (left >= 0) {
                sub = "다음 수유까지 " + dur(left);
            } else if (left > -12 * 60 * MIN) {
                sub = "수유 시간이 " + dur(-left) + " 지났어요";
                hot = true;
            }
        }
        v.setTextViewText(R.id.gw_sub, sub);
        v.setTextColor(R.id.gw_sub, hot ? accent : subColor);
        boolean undo = s.optJSONObject("undo") != null && now - p.getLong("undo_at", 0) < UNDO_MS && !busy.contains(",undo,");
        v.setViewVisibility(R.id.gw_undo, undo ? View.VISIBLE : View.GONE);
        if (undo) v.setOnClickPendingIntent(R.id.gw_undo, action(c, ACT_UNDO, "undo"));

        // 세 칸
        v.setTextViewText(R.id.gw_feed_v, feed == null ? "기록 없음" : ago(now - feed.optLong("at")));
        v.setTextViewText(R.id.gw_sleep_v, sleep == null ? "기록 없음" : sleeping ? "자는 중 " + dur(now - sleep.optLong("at")) : "깬 지 " + dur(now - sleep.optLong("at")));
        v.setTextViewText(R.id.gw_diaper_v, diaper == null ? "기록 없음" : ago(now - diaper.optLong("at")));
        hint(v, R.id.gw_feed_h, busy.contains(",feed,") ? "기록하는 중…" : canFeed ? "눌러서 기록" : "", accent);
        hint(v, R.id.gw_sleep_h, busy.contains(",sleep,") ? "기록하는 중…" : canSleep ? (sleeping ? "눌러서 깨우기" : "눌러서 재우기") : "", accent);
        hint(v, R.id.gw_diaper_h, busy.contains(",diaper,") ? "기록하는 중…" : canDiaper ? "눌러서 기록" : "", accent);
        v.setOnClickPendingIntent(R.id.gw_feed, canFeed ? action(c, ACT_TAP, "feed") : open);
        v.setOnClickPendingIntent(R.id.gw_sleep, canSleep ? action(c, ACT_TAP, "sleep") : open);
        v.setOnClickPendingIntent(R.id.gw_diaper, canDiaper ? action(c, ACT_TAP, "diaper") : open);
        return v;
    }

    private static void hint(RemoteViews v, int id, String text, int color) {
        v.setTextViewText(id, text);
        v.setTextColor(id, color);
        v.setViewVisibility(id, text.isEmpty() ? View.GONE : View.VISIBLE);
    }

    /** 걸린 시간: 46분 · 2시간 14분 · 3일 */
    static String dur(long ms) {
        long m = Math.max(1, Math.round(ms / (double) MIN));
        if (m < 60) return m + "분";
        if (m < 48 * 60) return (m / 60) + "시간" + (m % 60 > 0 ? " " + (m % 60) + "분" : "");
        return (m / (24 * 60)) + "일";
    }

    static String ago(long ms) {
        return ms < MIN ? "방금" : dur(ms) + " 전";
    }

    // ───────── 누름 · 알람 ─────────

    private static PendingIntent openApp(Context c) {
        Intent i = c.getPackageManager().getLaunchIntentForPackage(c.getPackageName());
        if (i == null) i = new Intent(c, MainActivity.class);
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        return PendingIntent.getActivity(c, 0, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    /** 위젯 → GiaWidgetProvider 로 가는 신호 */
    private static PendingIntent action(Context c, String act, String kind) {
        Intent i = new Intent(c, GiaWidgetProvider.class).setAction(act).setData(Uri.parse("gia-widget://" + kind)).putExtra("kind", kind);
        return PendingIntent.getBroadcast(c, 0, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    /** 조금 뒤에 신호 보내기. 화면이 꺼져 있으면 깨우지 않고, 켜질 때 옴(배터리를 쓰지 않음) */
    private static void later(Context c, String act, long ms) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        try {
            am.set(AlarmManager.ELAPSED_REALTIME, SystemClock.elapsedRealtime() + ms, action(c, act, "alarm"));
        } catch (Exception ignored) {
        }
    }

    static void cancel(Context c, String act) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        if (am != null) am.cancel(action(c, act, "alarm"));
    }
}
