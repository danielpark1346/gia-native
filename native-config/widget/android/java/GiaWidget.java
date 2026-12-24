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
import android.text.format.DateUtils;
import android.util.SizeF;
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
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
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
    static final String ACT_CARD_OFF = "com.giafamily.gia.widget.CARD_OFF";   // 잠금화면 수유 카드를 밀어서 치움

    private static final String PREFS = "gia_widget";
    private static final long MIN = 60_000L;
    private static final long STALE_MS = 5 * MIN;     // 이보다 오래된 상태면 다시 받음 (바뀌면 서버가 바로 알려 주므로 이건 신호를 놓쳤을 때를 위한 것)
    private static final long UNDO_MS = 75_000L;      // 되돌리기 단추를 보여주는 시간(서버는 10초~1분 뒤에 확정)
    private static final long QUEUE_MS = 60_000L;     // 누른 뒤 이 시간 안에 못 보내면 버림
    private static final float BIG_DP = 136f;         // 위젯 높이가 이만큼 되면 앱 모양으로 그림
    private static final long PICK_MS = 15_000L;      // '왼쪽·오른쪽·분유' 고르는 줄을 보여주는 시간
    private static final int JOB_FETCH = 7101, JOB_PICK = 7102, JOB_PUSH = 7103, JOB_SEND = 7110;
    private static final Object LOCK = new Object(), SEND = new Object();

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
        e.remove("picked");
        if (!token.equals(p.getString("token", ""))) for (String k : p.getAll().keySet()) if (k.startsWith("st:")) e.remove(k);
        if (other) e.remove("state").remove("state_at").remove("msg").remove("undo_at").remove("queue").remove("pick_at");   // 다른 사람·다른 아기 것이 남지 않게
        e.commit();
    }

    static void clearConfig(Context c) {
        prefs(c).edit().clear().commit();
    }

    // ───────── 서버 ─────────

    /** 서버 함수 호출. 연결이 안 되면 null */
    private static JSONObject rpc(Context c, Network net, String fn, JSONObject body) {
        JSONObject b = body == null ? new JSONObject() : body;
        try {
            if (b.optString("p_baby", "").isEmpty()) {   // 줄에 적힌 누름은 그때 보던 아기 것
                String baby = babyId(prefs(c));
                if (!baby.isEmpty()) b.put("p_baby", baby);
            }
        } catch (Exception ignored) {
        }
        return post(c, net, "/rest/v1/rpc/" + fn, "p_token", b);
    }

    private static JSONObject post(Context c, Network net, String path, String tokenName, JSONObject b) {
        SharedPreferences p = prefs(c);
        String url = p.getString("url", ""), key = p.getString("key", ""), token = p.getString("token", "");
        if (url.isEmpty() || token.isEmpty()) return null;
        HttpURLConnection h = null;
        try {
            b.put(tokenName, token);
            URL u = new URL(url + path);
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

    /**
     * 화면에 그릴 상태 = 서버가 준 상태 + 아직 보내는 중인 누름.
     * 누르는 순간 바로 바뀌어 보이고, 못 보내서 줄에서 빠지면 저절로 누르기 전 모습으로 돌아감(되돌리는 코드가 따로 없음).
     */
    private static JSONObject shown(SharedPreferences p) {
        JSONObject s = state(p);
        if (s == null) return null;
        JSONArray q = queue(p);
        String baby = babyId(p);
        long now = System.currentTimeMillis();
        for (int i = 0; i < q.length(); i++) {
            JSONObject o = q.optJSONObject(i);
            if (o == null || "undo".equals(o.optString("op")) || now - o.optLong("at") >= QUEUE_MS || !baby.equals(o.optString("baby"))) continue;
            try {
                after(s, "bottle".equals(o.optString("op")) ? "bottle" : o.optString("k"), o.optLong("at"));
                s.remove("undo");
            } catch (Exception ignored) {
            }
        }
        return s;
    }

    /** 누르면 어떻게 바뀌는지 (아이폰 GiaLive.swift 의 GiaMath 와 같은 규칙). at = 누른 시각 */
    static void after(JSONObject s, String k, long at) throws Exception {
        JSONObject t = s.optJSONObject("timer");
        boolean on = t != null && t.optLong("start") > 0;
        if ("L".equals(k) || "R".equals(k) || "B".equals(k)) {
            if (!on) t = new JSONObject().put("start", at);
            String side = t.isNull("side") ? "" : t.optString("side");
            if (!side.isEmpty()) t.put(side, t.optDouble(side, 0) + Math.max(0, at - t.optLong("sideAt", at)) / 1000.0);
            boolean pause = side.equals(k);   // 돌던 쪽을 또 누름 → 잠깐 멈춤
            t.put("side", pause ? JSONObject.NULL : k).put("sideAt", pause ? JSONObject.NULL : (Object) at);
            s.put("timer", t);
        } else if ("stop".equals(k)) {
            if (!on) return;
            fed(s, t.optLong("start"));
            s.remove("timer");
        } else if ("cancel".equals(k)) {
            s.remove("timer");
        } else if ("bottle".equals(k)) {
            fed(s, at);
        } else if ("sleep_start".equals(k) || "sleep_end".equals(k)) {
            s.put("sleep", new JSONObject().put("on", "sleep_start".equals(k)).put("at", at));
        } else if ("diaper".equals(k)) {
            s.put("diaper", new JSONObject().put("at", at));
        }
    }

    /** 수유 시각을 옮김. 다음 수유까지의 간격은 그대로 */
    private static void fed(JSONObject s, long at) throws Exception {
        JSONObject old = s.optJSONObject("feed"), f = new JSONObject().put("at", at);
        if (old != null && old.optLong("next") > 0 && old.optLong("at") > 0) f.put("next", at + old.optLong("next") - old.optLong("at"));
        s.put("feed", f);
    }

    /** 서버 답을 저장. 열쇠가 더는 안 통하면(나가기·가족에서 빠짐) 기록을 지우고 가림 */
    private static boolean keep(SharedPreferences p, SharedPreferences.Editor e, JSONObject r) {
        if (r == null) return false;
        if (r.optBoolean("ok")) {
            JSONObject b = r.optJSONObject("baby");
            String id = b == null ? "" : b.optString("id", ""), now = p.getString("baby", "");
            if (!id.isEmpty()) e.putString("st:" + id, r.toString());
            if (!now.isEmpty() && !id.isEmpty() && !now.equals(id)) return true;   // 그 사이 다른 아기로 바꿨음 → 화면은 그대로 두고 따로 담아 둠
            e.putString("state", r.toString()).putLong("state_at", System.currentTimeMillis()).remove("dead");
            return true;
        }
        if ("token".equals(r.optString("why"))) e.remove("state").remove("state_at").remove("msg").putBoolean("dead", true);
        return false;
    }

    /** 새로 받기 (다른 스레드에서 부름) */
    static boolean fetch(Context c, Network net) {
        SharedPreferences p = prefs(c);
        if (p.getString("token", "").isEmpty()) return true;
        long had = p.getLong("state_at", 0);
        JSONObject r = rpc(c, net, "widget_state", null);
        synchronized (LOCK) {   // 받는 사이에 눌렀거나 누름의 답을 이미 받았으면 그쪽이 더 새 것 → 덮어쓰지 않음
            if (r != null && r.optBoolean("ok") && (queue(p).length() > 0 || p.getLong("state_at", 0) != had)) return true;
            SharedPreferences.Editor e = p.edit();
            keep(p, e, r);
            e.commit();
        }
        return r != null;
    }

    // ───────── 누름을 줄에 적고 보내기 ─────────

    /** 칸을 누름: kind = feed(고르는 줄 열기) · sleep · diaper · pick_x(고르는 줄 닫기) · L · R · B · stop · cancel(수유 타이머) */
    static void tap(Context c, String kind) {
        SharedPreferences p = prefs(c);
        JSONObject s = state(p);
        if (s == null || kind == null) return;
        if ("next_baby".equals(kind)) {
            nextBaby(c, p, s);
            return;
        }
        if (s.optBoolean("loading")) return;   // 바꾼 아기의 기록을 아직 못 받음: 잘못 누르지 않게
        if ("feed".equals(kind)) {   // 어느 쪽인지 고르게 함 (서버는 아직 안 부름)
            p.edit().putLong("pick_at", System.currentTimeMillis()).commit();
            return;
        }
        if ("pick_x".equals(kind)) {
            p.edit().remove("pick_at").commit();
            return;
        }
        if ("ml_minus".equals(kind) || "ml_plus".equals(kind)) {   // 젖병 양: 10ml씩. 맞춘 값은 기억해 둠
            int ml = bottleMl(p, s) + ("ml_plus".equals(kind) ? 10 : -10);
            p.edit().putInt("bot_ml", Math.max(10, Math.min(300, ml))).commit();
            return;
        }
        if ("bottle".equals(kind)) {   // 젖병: 맞춰 둔 양으로 바로 기록
            int ml = bottleMl(p, s);
            synchronized (LOCK) {
                JSONArray q = queue(p);
                for (int i = 0; i < q.length(); i++) if ("bottle".equals(q.optJSONObject(i).optString("op"))) return;   // 같은 것을 보내는 중
                put(p, q, "bottle", UUID.randomUUID().toString(), String.valueOf(ml), "feed");
            }
            p.edit().putInt("bot_ml", ml).remove("pick_at").commit();
            send(c);
            return;
        }
        if ("L".equals(kind) || "R".equals(kind) || "B".equals(kind) || "stop".equals(kind) || "cancel".equals(kind)) {
            synchronized (LOCK) {
                JSONArray q = queue(p);
                JSONObject last = q.length() > 0 ? q.optJSONObject(q.length() - 1) : null;   // 보내는 중이어도 이어서 누를 수 있음(왼쪽 → 바로 끝). 차례로 보냄
                if (last != null && kind.equals(last.optString("k")) && System.currentTimeMillis() - last.optLong("at") < 700) return;   // 두 번 스친 것
                put(p, q, "feed", UUID.randomUUID().toString(), kind, "feed");
            }
            p.edit().remove("pick_at").commit();
            send(c);
            return;
        }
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

    /** 이름을 누름: 다음 아기로. 전에 받아 둔 것이 있으면 바로 보여주고 새로 받음 */
    private static void nextBaby(Context c, SharedPreferences p, JSONObject s) {
        JSONArray l = s.optJSONArray("babies");
        if (l == null || l.length() < 2) return;
        String now = babyId(p);
        int at = 0;
        for (int i = 0; i < l.length(); i++) if (now.equals(l.optJSONObject(i).optString("id"))) at = i;
        JSONObject n = l.optJSONObject((at + 1) % l.length());
        String id = n.optString("id");
        JSONObject to = null;
        try {
            String old = p.getString("st:" + id, "");
            if (!old.isEmpty()) to = new JSONObject(old);
        } catch (Exception ignored) {
        }
        try {
            if (to == null) {
                to = new JSONObject().put("ok", true).put("loading", true).put("baby", n).put("can", s.optJSONObject("can"));
            }
            to.put("babies", l);
            to.remove("undo");
        } catch (Exception e) {
            return;
        }
        p.edit().putString("st:" + now, s.toString()).putString("state", to.toString()).putLong("state_at", 0).putString("baby", id).putBoolean("picked", true)
                .putString("name", n.optString("name", "")).putBoolean("boy", "M".equals(n.optString("gender")))
                .remove("bot_ml").remove("pick_at").remove("undo_at").remove("msg").remove("msg_at").commit();
        schedule(c, JOB_PICK, true);   // 바로 받아 옴
    }

    /** 앱에 알려줄 것: 위젯에서 고른 아기 (앱이 마지막으로 정해 준 뒤에 바꿨을 때만) */
    static String picked(Context c) {
        SharedPreferences p = prefs(c);
        return p.getBoolean("picked", false) ? p.getString("baby", "") : "";
    }

    /** 아기 이름. 둘 이상이면 옆에 작은 화살표가 붙고, 누르면 다음 아기 */
    private static void who(Context c, RemoteViews v, int box, int arrow, JSONObject s, int color) {
        JSONArray l = s.optJSONArray("babies");
        boolean many = l != null && l.length() > 1;
        v.setViewVisibility(arrow, many ? View.VISIBLE : View.GONE);
        if (many) v.setInt(arrow, "setColorFilter", color);
        v.setOnClickPendingIntent(box, many ? action(c, ACT_TAP, "next_baby") : openApp(c));
    }

    /** 젖병 양: 이 기기에서 맞춘 값 → 없으면 지난번에 먹인 양(10ml 단위) → 그것도 없으면 60 */
    static int bottleMl(SharedPreferences p, JSONObject s) {
        int ml = p.getInt("bot_ml", 0);
        if (ml <= 0) {
            JSONObject b = s == null ? null : s.optJSONObject("bottle");
            ml = b == null ? 60 : (int) (Math.round(b.optInt("ml", 60) / 10.0) * 10);
        }
        return Math.max(10, Math.min(300, ml));
    }

    private static String bottleName(JSONObject s) {
        JSONObject b = s == null ? null : s.optJSONObject("bottle");
        return b != null && "pumped".equals(b.optString("kind")) ? "유축" : "분유";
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
            o.put("baby", babyId(p));
            q.put(o);
        } catch (Exception ignored) {
        }
        p.edit().putString("queue", q.toString()).commit();
    }

    /** 줄에서 하나 뺀 것 */
    private static JSONArray without(JSONArray q, String id) {
        JSONArray left = new JSONArray();
        for (int i = 0; i < q.length(); i++) {
            JSONObject o = q.optJSONObject(i);
            if (o != null && !id.equals(o.optString("id"))) left.put(o);
        }
        return left;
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

    /** 줄에 있는 것을 차례로 보냄 (다른 스레드에서 부름). 연결이 안 되면 false. 한 번에 한 곳에서만: 빠르게 여러 번 눌러도 누른 차례 그대로 */
    static boolean drain(Context c, Network net) {
        synchronized (SEND) {
            return drainAll(c, net);
        }
    }

    private static boolean drainAll(Context c, Network net) {
        SharedPreferences p = prefs(c);
        for (int guard = 0; guard < 10; guard++) {
            expire(c);
            JSONObject o;
            synchronized (LOCK) {
                o = queue(p).optJSONObject(0);
            }
            if (o == null) return true;
            String id = o.optString("id"), k = o.optString("k");
            boolean undo = "undo".equals(o.optString("op")), timer = "feed".equals(o.optString("op")), bottle = "bottle".equals(o.optString("op"));
            String fn = undo ? "widget_undo" : timer ? "widget_feed" : bottle ? "widget_bottle" : "widget_tap";
            JSONObject r = null;
            try {
                JSONObject b = new JSONObject();
                b.put("p_tap", id);
                if (!o.optString("baby", "").isEmpty()) b.put("p_baby", o.optString("baby"));
                if (timer) b.put("p_act", k);
                else if (bottle) b.put("p_ml", Integer.parseInt(k));
                else if (!undo) b.put("p_kind", k);
                r = rpc(c, net, fn, b);
                if (r == null) {
                    Thread.sleep(1200);
                    r = rpc(c, net, fn, b);   // 같은 번호로 한 번 더: 두 번 기록되지 않음
                }
            } catch (Exception ignored) {
            }
            if (r == null) return false;
            SharedPreferences.Editor e = p.edit().remove("undo_at");
            boolean ok = keep(p, e, r);
            String msg;
            if (timer && ok) {
                JSONObject a = r.optJSONObject("act"), t = r.optJSONObject("timer");
                String why = a == null ? "" : a.optString("why");
                boolean did = a != null && a.optBoolean("did");
                if ("stop".equals(k)) {
                    msg = did ? (a.optBoolean("saved") ? "수유 기록했어요" : "너무 짧아서 기록하지 않았어요")
                            : "long".equals(why) ? "3시간이 넘었어요. 앱에서 확인해 주세요" : "타이머가 이미 꺼져 있어요";
                } else if ("cancel".equals(k)) {
                    msg = "수유 타이머를 껐어요";
                } else {
                    String side = t == null || t.isNull("side") ? "" : t.optString("side");
                    msg = !did ? "다시 눌러 주세요" : side.isEmpty() ? "잠깐 멈췄어요" : ("L".equals(side) ? "왼쪽" : "R".equals(side) ? "오른쪽" : "젖병") + " 수유 시작";
                }
            } else if (timer) {
                String why = r.optString("why");
                msg = "role".equals(why) ? "기록 권한이 없어요" : "Gia 앱을 한 번 열어 주세요";
            } else if (undo) {
                msg = r.optBoolean("undone") ? "되돌렸어요" : "이미 기록됐어요. 앱에서 지울 수 있어요";
            } else if (bottle && ok && r.optBoolean("did")) {
                msg = bottleName(r) + " " + k + "ml 기록했어요";
                e.putLong("undo_at", System.currentTimeMillis());
            } else if (ok && r.optBoolean("did")) {
                msg = ("feed".equals(k) ? "수유" : "diaper".equals(k) ? "기저귀" : "sleep_start".equals(k) ? "잠든 시각" : "깬 시각") + " 기록했어요";
                e.putLong("undo_at", System.currentTimeMillis());
            } else if (ok) {
                msg = "이미 기록돼 있어요";
            } else {
                String why = r.optString("why");
                msg = "role".equals(why) ? "기록 권한이 없어요" : "rate".equals(why) ? "잠시 뒤에 다시 눌러 주세요" : "Gia 앱을 한 번 열어 주세요";
            }
            synchronized (LOCK) {   // 새 상태 저장과 줄에서 빼기를 한 번에(따로 하면 그 사이 두 번 눌린 것처럼 보일 수 있음)
                e.putString("msg", msg).putLong("msg_at", System.currentTimeMillis()).putString("queue", without(queue(p), id).toString()).commit();
            }
            render(c);
            if (!undo && !timer) later(c, ACT_REFRESH, UNDO_MS + 5000);   // 되돌리기 시간이 지나면 새로 받아 단추를 치움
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

    /** 서버가 '바뀌었어요'라고 알려 줌 (다른 스레드에서 부름): 지금 바로 새로 받아 그림. 인터넷이 막혀 있으면 '작업'으로 다시 */
    static void pushed(Context c) {
        if (!ready(c)) return;   // 이 휴대폰에서는 안 씀
        if (!fetch(c, null)) schedule(c, JOB_PUSH, true);
        render(c);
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
        return jobId == JOB_FETCH || jobId == JOB_PICK || jobId == JOB_PUSH;
    }

    /** 1분마다: 글만 다시 그림. 상태가 오래됐으면 true(새로 받아야 함) */
    static boolean stale(Context c) {
        SharedPreferences p = prefs(c);
        JSONObject s = state(p);
        boolean timer = s != null && s.optJSONObject("timer") != null;   // 타이머가 도는 동안은 더 자주 맞춤(앱·다른 폰에서 끝냈을 수 있음)
        return !p.getString("token", "").isEmpty() && System.currentTimeMillis() - p.getLong("state_at", 0) > (timer ? MIN : STALE_MS);
    }

    /** 앱이 열쇠를 맡겨 두었는지 (위젯을 안 붙였어도 수유 카드에 씀) */
    static boolean ready(Context c) {
        return !prefs(c).getString("token", "").isEmpty();
    }

    /** 지금 도는 수유가 시작한 시각 (없으면 0) */
    static long timerStart(Context c) {
        JSONObject s = shown(prefs(c)), t = s == null ? null : s.optJSONObject("timer");
        return t == null ? 0 : t.optLong("start");
    }

    // ───────── 그리기 ─────────

    static void render(Context c) {
        Context app = c.getApplicationContext();
        int[] ids = ids(app), lock = lockIds(app);
        SharedPreferences sp = prefs(app);
        boolean card = false;
        try {
            card = GiaFeedCard.sync(app, !ready(app) || sp.getBoolean("dead", false) ? null : shown(sp));   // 수유 중이면 잠금화면·알림줄 카드
        } catch (Throwable ignored) {
        }
        if (ids.length == 0 && lock.length == 0) {
            if (card) later(app, ACT_TICK, 2 * MIN);   // 카드가 떠 있는 동안만: 다른 폰에서 끝냈는데 신호를 놓쳤을 때를 위해
            else cancel(app, ACT_TICK);
            cancel(app, ACT_REFRESH);
            return;
        }
        AppWidgetManager m = AppWidgetManager.getInstance(app);
        if (ids.length > 0) {   // 높이가 되면 앱 모양(왼쪽·오른쪽 / 젖병·수면·기저귀), 아주 낮으면 세 칸짜리
            if (Build.VERSION.SDK_INT >= 31) {
                Map<SizeF, RemoteViews> bySize = new HashMap<>();
                bySize.put(new SizeF(120f, 40f), build(app));
                bySize.put(new SizeF(120f, BIG_DP), buildBig(app));
                m.updateAppWidget(ids, new RemoteViews(bySize));
            } else {
                for (int id : ids) {
                    int h = m.getAppWidgetOptions(id).getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 0);
                    m.updateAppWidget(id, h >= BIG_DP ? buildBig(app) : build(app));
                }
            }
        }
        if (lock.length > 0) m.updateAppWidget(lock, buildLock(app));
        long pick = PICK_MS - (System.currentTimeMillis() - prefs(app).getLong("pick_at", 0));
        later(app, ACT_TICK, pick > 0 && pick <= PICK_MS ? pick + 300 : MIN);   // 고르는 줄은 15초 뒤 저절로 닫힘
    }

    /** 잠금화면용: 보기만. 화면이 꺼진 동안엔 1분마다 다시 그리지 않으므로 '몇 분 전' 대신 시각을 보여줌. 남이 볼 수 있어 아기 이름은 안 씀 */
    private static RemoteViews buildLock(Context c) {
        SharedPreferences p = prefs(c);
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.gia_widget_lock);
        v.setOnClickPendingIntent(android.R.id.background, openApp(c));
        JSONObject s = p.getString("token", "").isEmpty() || p.getBoolean("dead", false) ? null : shown(p);
        JSONObject feed = s == null ? null : s.optJSONObject("feed"), sleep = s == null ? null : s.optJSONObject("sleep");
        JSONObject timer = s == null ? null : s.optJSONObject("timer");
        v.setTextViewText(R.id.gl_feed, s == null ? "Gia 앱을 열어 주세요" : timer != null ? "🍼 수유 중 · " + clock(timer.optLong("start")) + "부터" : "🍼 " + (feed == null ? "기록 없음" : clock(feed.optLong("at"))));
        String next = timer == null && feed != null && feed.optLong("next", 0) > System.currentTimeMillis() - 3 * 60 * MIN ? "다음 " + clock(feed.optLong("next")) : "";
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
        JSONObject s = shown(p);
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
        String none = s.optBoolean("loading") ? "…" : "기록 없음";
        boolean canFeed = quick && can != null && can.optBoolean("feed");
        boolean canSleep = quick && can != null && can.optBoolean("sleep");
        boolean canDiaper = quick && can != null && can.optBoolean("diaper");
        String busy = ",";
        JSONArray q = queue(p);
        for (int i = 0; i < q.length(); i++) if (now - q.optJSONObject(i).optLong("at") < QUEUE_MS) busy += q.optJSONObject(i).optString("kind") + ",";

        String name = baby == null ? "" : baby.optString("name", "");
        v.setTextViewText(R.id.gw_name, name.isEmpty() ? p.getString("name", "Gia") : name);
        who(c, v, R.id.gw_who, R.id.gw_more, s, subColor);

        // 머리줄 오른쪽: 방금 한 일 → 없으면 다음 수유까지 남은 시간
        String msg = now - p.getLong("msg_at", 0) < UNDO_MS && busy.length() == 1 ? p.getString("msg", "") : "";   // 방금 또 눌렀으면 앞 글은 지움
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
        JSONObject timer = s.optJSONObject("timer");
        boolean picking = timer == null && canFeed && now - p.getLong("pick_at", 0) < PICK_MS;
        v.setViewVisibility(R.id.gw_tiles, timer == null && !picking ? View.VISIBLE : View.GONE);
        v.setViewVisibility(R.id.gw_pick, picking ? View.VISIBLE : View.GONE);
        v.setViewVisibility(R.id.gw_timer, timer != null ? View.VISIBLE : View.GONE);
        if (timer != null) {   // 수유 타이머가 도는 중: 머리줄 단추는 '취소'
            String side = timer.isNull("side") ? "" : timer.optString("side");
            long l = timer.optLong("L"), r = timer.optLong("R"), b = timer.optLong("B");
            long run = side.isEmpty() ? 0 : Math.max(0, now - timer.optLong("sideAt", now));
            long total = (l + r + b) * 1000 + run;
            String bottle = "pumped".equals(timer.optString("botKind")) ? "유축" : "분유";
            v.setTextViewText(R.id.gw_t_label, "L".equals(side) ? "🤱 왼쪽 수유 중" : "R".equals(side) ? "🤱 오른쪽 수유 중" : "B".equals(side) ? "🍼 " + bottle + " 수유 중" : "⏸ 잠깐 멈춤");
            v.setTextColor(R.id.gw_t_label, side.isEmpty() ? subColor : accent);
            clockView(v, R.id.gw_t_clock, total, !side.isEmpty());
            side(v, R.id.gw_t_l, "왼쪽", l * 1000 + ("L".equals(side) ? run : 0), "L".equals(side), accent, c);
            side(v, R.id.gw_t_r, "오른쪽", r * 1000 + ("R".equals(side) ? run : 0), "R".equals(side), accent, c);
            side(v, R.id.gw_t_b, bottle, b * 1000 + ("B".equals(side) ? run : 0), "B".equals(side), accent, c);
            v.setOnClickPendingIntent(R.id.gw_t_box, open);
            v.setOnClickPendingIntent(R.id.gw_t_l, canFeed ? action(c, ACT_TAP, "L") : open);
            v.setOnClickPendingIntent(R.id.gw_t_r, canFeed ? action(c, ACT_TAP, "R") : open);
            v.setOnClickPendingIntent(R.id.gw_t_b, canFeed ? action(c, ACT_TAP, "B") : open);
            v.setViewVisibility(R.id.gw_t_b, b > 0 || "B".equals(side) ? View.VISIBLE : View.GONE);   // 젖병 타이머는 앱에서 켰을 때만 보임
            v.setOnClickPendingIntent(R.id.gw_t_stop, canFeed ? action(c, ACT_TAP, "stop") : open);
            v.setViewVisibility(R.id.gw_t_stop, canFeed ? View.VISIBLE : View.GONE);
            v.setViewVisibility(R.id.gw_mic, View.GONE);
            v.setTextViewText(R.id.gw_undo, "취소");
            v.setViewVisibility(R.id.gw_undo, canFeed ? View.VISIBLE : View.GONE);
            if (canFeed) v.setOnClickPendingIntent(R.id.gw_undo, action(c, ACT_TAP, "cancel"));
            if (msg.isEmpty()) {
                v.setTextViewText(R.id.gw_sub, canFeed ? "끝을 누르면 기록돼요" : "수유 중이에요");
                v.setTextColor(R.id.gw_sub, subColor);
            }
            return v;
        }
        v.setTextViewText(R.id.gw_undo, "되돌리기");
        v.setViewVisibility(R.id.gw_undo, undo && !picking ? View.VISIBLE : View.GONE);
        if (undo) v.setOnClickPendingIntent(R.id.gw_undo, action(c, ACT_UNDO, "undo"));
        mic(c, v, R.id.gw_mic, can, !undo && !picking, accent);
        if (picking) {   // 수유를 눌렀음: 어느 쪽으로 시작할지
            v.setTextViewText(R.id.gw_sub, "어느 쪽으로 시작할까요?");
            v.setTextColor(R.id.gw_sub, accent);
            v.setOnClickPendingIntent(R.id.gw_pick_l, action(c, ACT_TAP, "L"));
            v.setOnClickPendingIntent(R.id.gw_pick_r, action(c, ACT_TAP, "R"));
            v.setTextViewText(R.id.gw_pick_b, "🍼\n" + bottleName(s) + " " + bottleMl(p, s) + "ml");
            v.setOnClickPendingIntent(R.id.gw_pick_b, action(c, ACT_TAP, "bottle"));
            v.setOnClickPendingIntent(R.id.gw_pick_x, action(c, ACT_TAP, "pick_x"));
            return v;
        }

        // 세 칸
        v.setTextViewText(R.id.gw_feed_v, feed == null ? none : ago(now - feed.optLong("at")));
        v.setTextViewText(R.id.gw_sleep_v, sleep == null ? none : sleeping ? "자는 중 " + dur(now - sleep.optLong("at")) : "깬 지 " + dur(now - sleep.optLong("at")));
        v.setTextViewText(R.id.gw_diaper_v, diaper == null ? none : ago(now - diaper.optLong("at")));
        hint(v, R.id.gw_feed_h, canFeed ? "눌러서 시작" : "", accent);
        hint(v, R.id.gw_sleep_h, canSleep ? (sleeping ? "눌러서 깨우기" : "눌러서 재우기") : "", accent);
        hint(v, R.id.gw_diaper_h, canDiaper ? "눌러서 기록" : "", accent);
        v.setOnClickPendingIntent(R.id.gw_feed, canFeed ? action(c, ACT_TAP, "feed") : open);
        v.setOnClickPendingIntent(R.id.gw_sleep, canSleep ? action(c, ACT_TAP, "sleep") : open);
        v.setOnClickPendingIntent(R.id.gw_diaper, canDiaper ? action(c, ACT_TAP, "diaper") : open);
        return v;
    }

    /** 보통 크기: 앱의 수유 타이머를 줄인 모양. 왼쪽·오른쪽·젖병을 누르면 바로 타이머가 돎 */
    private static RemoteViews buildBig(Context c) {
        SharedPreferences p = prefs(c);
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.gia_widget_big);
        PendingIntent open = openApp(c);
        v.setOnClickPendingIntent(android.R.id.background, open);

        boolean has = !p.getString("token", "").isEmpty(), dead = p.getBoolean("dead", false);
        JSONObject s = shown(p);
        if (!has || dead || s == null) {
            v.setViewVisibility(R.id.gb_main, View.GONE);
            v.setViewVisibility(R.id.gb_empty, View.VISIBLE);
            v.setTextViewText(R.id.gb_empty, !has ? "Gia 앱을 열면 위젯이 켜져요" : dead ? "Gia 앱에서 위젯을 다시 켜 주세요" : "기록을 불러오는 중이에요");
            v.setOnClickPendingIntent(R.id.gb_empty, open);
            return v;
        }
        v.setViewVisibility(R.id.gb_main, View.VISIBLE);
        v.setViewVisibility(R.id.gb_empty, View.GONE);

        long now = System.currentTimeMillis();
        boolean quick = p.getBoolean("quick", false), boy = p.getBoolean("boy", false);
        int accent = c.getColor(boy ? R.color.gia_widget_accent_boy : R.color.gia_widget_accent);
        int subColor = c.getColor(R.color.gia_widget_sub);
        JSONObject baby = s.optJSONObject("baby"), can = s.optJSONObject("can");
        JSONObject feed = s.optJSONObject("feed"), sleep = s.optJSONObject("sleep"), diaper = s.optJSONObject("diaper"), timer = s.optJSONObject("timer");
        boolean sleeping = sleep != null && sleep.optBoolean("on");
        String none = s.optBoolean("loading") ? "…" : "기록 없음";
        boolean canFeed = quick && can != null && can.optBoolean("feed");
        boolean canSleep = quick && can != null && can.optBoolean("sleep");
        boolean canDiaper = quick && can != null && can.optBoolean("diaper");
        String busy = ",";
        JSONArray q = queue(p);
        for (int i = 0; i < q.length(); i++) if (now - q.optJSONObject(i).optLong("at") < QUEUE_MS) busy += q.optJSONObject(i).optString("kind") + ",";

        String name = baby == null ? "" : baby.optString("name", "");
        v.setTextViewText(R.id.gb_name, name.isEmpty() ? p.getString("name", "Gia") : name);
        who(c, v, R.id.gb_who, R.id.gb_more, s, subColor);

        // 머리줄 오른쪽: 방금 한 일 → 수유 중이면 안내 → 아니면 마지막 수유와 다음 수유
        String msg = now - p.getLong("msg_at", 0) < UNDO_MS && busy.length() == 1 ? p.getString("msg", "") : "";   // 방금 또 눌렀으면 앞 글은 지움
        String sub = busy.contains(",undo,") ? "되돌리는 중…" : msg;
        boolean hot = false;
        if (sub.isEmpty() && timer != null) {
            sub = canFeed ? "끝을 누르면 기록돼요" : "수유 중이에요";
        } else if (sub.isEmpty() && feed != null) {
            sub = "수유 " + ago(now - feed.optLong("at"));
            long left = feed.optLong("next", 0) > 0 && !sleeping ? feed.optLong("next") - now : Long.MIN_VALUE;
            if (left >= 0) {
                sub += " · 다음까지 " + dur(left);
            } else if (left > -12 * 60 * MIN) {
                sub += " · " + dur(-left) + " 지남";
                hot = true;
            }
        } else if (sub.isEmpty()) {
            sub = s.optBoolean("loading") ? "불러오는 중…" : "수유 기록 없음";
        }
        v.setTextViewText(R.id.gb_sub, sub);
        v.setTextColor(R.id.gb_sub, hot ? accent : subColor);

        // 머리줄 단추: 수유 중이면 취소·끝, 아니면 (방금 누른 것) 되돌리기
        boolean run = timer != null && canFeed;
        boolean undo = timer == null && s.optJSONObject("undo") != null && now - p.getLong("undo_at", 0) < UNDO_MS && !busy.contains(",undo,");
        v.setViewVisibility(R.id.gb_cancel, run ? View.VISIBLE : View.GONE);
        v.setViewVisibility(R.id.gb_stop, run ? View.VISIBLE : View.GONE);
        v.setViewVisibility(R.id.gb_undo, undo ? View.VISIBLE : View.GONE);
        if (run) {
            v.setInt(R.id.gb_stop, "setBackgroundResource", boy ? R.drawable.gia_widget_pill_on_boy : R.drawable.gia_widget_pill_on);
            v.setTextColor(R.id.gb_stop, 0xFFFFFFFF);
            v.setOnClickPendingIntent(R.id.gb_cancel, action(c, ACT_TAP, "cancel"));
            v.setOnClickPendingIntent(R.id.gb_stop, action(c, ACT_TAP, "stop"));
        }
        if (undo) v.setOnClickPendingIntent(R.id.gb_undo, action(c, ACT_UNDO, "undo"));
        mic(c, v, R.id.gb_mic, can, !run && !undo, accent);

        // 윗줄 왼쪽·오른쪽, 아랫줄 젖병: 지금 도는 쪽은 시계가 저절로 올라가고 테두리가 강조색
        String side = timer == null || timer.isNull("side") ? "" : timer.optString("side");
        long run0 = side.isEmpty() ? 0 : Math.max(0, now - timer.optLong("sideAt", now));
        sideTile(v, R.id.gb_l, R.id.gb_l_l, R.id.gb_l_v, "왼쪽", timer == null ? 0 : timer.optLong("L") * 1000 + ("L".equals(side) ? run0 : 0), "L".equals(side), timer != null, canFeed, boy, accent, subColor);
        sideTile(v, R.id.gb_r, R.id.gb_r_l, R.id.gb_r_v, "오른쪽", timer == null ? 0 : timer.optLong("R") * 1000 + ("R".equals(side) ? run0 : 0), "R".equals(side), timer != null, canFeed, boy, accent, subColor);
        // 젖병: −/＋로 양을 맞추고 가운데를 누르면 바로 기록
        v.setTextViewText(R.id.gb_b_l, canFeed ? "🍼 " + bottleName(s) + " 기록" : "🍼 " + bottleName(s));
        v.setTextColor(R.id.gb_b_l, canFeed ? accent : subColor);
        v.setTextViewText(R.id.gb_b_v, bottleMl(p, s) + "ml");
        v.setViewVisibility(R.id.gb_b_minus, canFeed ? View.VISIBLE : View.GONE);
        v.setViewVisibility(R.id.gb_b_plus, canFeed ? View.VISIBLE : View.GONE);
        v.setOnClickPendingIntent(R.id.gb_b_minus, canFeed ? action(c, ACT_TAP, "ml_minus") : open);
        v.setOnClickPendingIntent(R.id.gb_b_plus, canFeed ? action(c, ACT_TAP, "ml_plus") : open);
        v.setOnClickPendingIntent(R.id.gb_b_mid, canFeed ? action(c, ACT_TAP, "bottle") : open);
        v.setOnClickPendingIntent(R.id.gb_l, canFeed ? action(c, ACT_TAP, "L") : open);
        v.setOnClickPendingIntent(R.id.gb_r, canFeed ? action(c, ACT_TAP, "R") : open);
        v.setOnClickPendingIntent(R.id.gb_b, open);

        // 아랫줄 수면·기저귀
        v.setTextViewText(R.id.gb_sleep_l, canSleep ? (sleeping ? "😴 눌러서 깨우기" : "😴 눌러서 재우기") : "😴 수면");
        v.setTextViewText(R.id.gb_sleep_v, sleep == null ? none : sleeping ? "자는 중 " + dur(now - sleep.optLong("at")) : "깬 지 " + dur(now - sleep.optLong("at")));
        v.setTextViewText(R.id.gb_diaper_l, canDiaper ? "🧷 눌러서 기록" : "🧷 기저귀");
        v.setTextViewText(R.id.gb_diaper_v, diaper == null ? none : ago(now - diaper.optLong("at")));
        v.setOnClickPendingIntent(R.id.gb_sleep, canSleep ? action(c, ACT_TAP, "sleep") : open);
        v.setOnClickPendingIntent(R.id.gb_diaper, canDiaper ? action(c, ACT_TAP, "diaper") : open);
        return v;
    }

    /** 수유 타이머의 한 칸: 이름(+안내) · 그쪽으로 먹인 시간 */
    private static void sideTile(RemoteViews v, int box, int label, int clock, String name, long ms, boolean on, boolean plain, boolean canFeed, boolean boy, int accent, int subColor) {
        v.setTextViewText(label, on ? name + " · 먹이는 중" : plain || !canFeed ? name : name + " · 눌러서 시작");
        v.setTextColor(label, on ? accent : subColor);
        clockView(v, clock, ms, on);
        v.setInt(box, "setBackgroundResource", on ? (boy ? R.drawable.gia_widget_tile_on_boy : R.drawable.gia_widget_tile_on) : R.drawable.gia_widget_tile);
    }

    /** 시계. 도는 중이면 저절로 올라가고, 아니면 그 숫자 그대로.
     *  안드로이드 시계 부품은 멈춰 있어도 위젯이 화면에 늦게 붙은 만큼 숫자가 커져 보여서(00:00 이 00:05 로) 멈췄을 때는 글로 적어 둠 */
    private static void clockView(RemoteViews v, int id, long ms, boolean on) {
        v.setChronometer(id, SystemClock.elapsedRealtime() - ms, null, on);
        if (!on) v.setTextViewText(id, DateUtils.formatElapsedTime(ms / 1000));
    }

    /** 타이머 줄의 쪽 단추: 이름 + 그쪽으로 먹인 시간. 지금 도는 쪽은 강조색 */
    private static void side(RemoteViews v, int id, String name, long ms, boolean on, int accent, Context c) {
        v.setTextViewText(id, ms >= 30_000L ? name + "\n" + dur(ms) : name);
        v.setTextColor(id, on ? accent : c.getColor(R.color.gia_widget_ink));
    }

    private static void hint(RemoteViews v, int id, String text, int color) {
        v.setTextViewText(id, text);
        v.setTextColor(id, color);
        v.setViewVisibility(id, text.isEmpty() ? View.GONE : View.VISIBLE);
    }

    /** 걸린 시간: 46분 · 2시간 14분 · 28시간(10시간부터는 분을 뺌) · 3일 */
    static String dur(long ms) {
        long m = Math.max(1, Math.round(ms / (double) MIN));
        if (m < 60) return m + "분";
        if (m < 48 * 60) return (m / 60) + "시간" + (m % 60 > 0 && m < 600 ? " " + (m % 60) + "분" : "");
        return (m / (24 * 60)) + "일";
    }

    static String ago(long ms) {
        return ms < MIN ? "방금" : dur(ms) + " 전";
    }

    // ───────── 누름 · 알람 ─────────

    static PendingIntent openApp(Context c) {
        Intent i = c.getPackageManager().getLaunchIntentForPackage(c.getPackageName());
        if (i == null) i = new Intent(c, MainActivity.class);
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        return PendingIntent.getActivity(c, 0, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    /** 위젯 → GiaWidgetProvider 로 가는 신호 */
    /** 마이크: 앱을 열지 않고 홈 화면 위에 작은 창을 띄워 바로 들음. 위젯은 마이크를 쓸 수 없어서 듣는 것은 작은 창(GiaVoiceActivity)이 함 */
    static final String EXTRA_GO = "gia_go";

    private static PendingIntent openVoice(Context c) {
        Intent i = new Intent(c, GiaVoiceActivity.class).setAction("com.giafamily.gia.widget.VOICE");
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_NO_ANIMATION);
        return PendingIntent.getActivity(c, 7, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    static String currentBaby(Context c) {
        return babyId(prefs(c));
    }

    /** 말한 글을 서버 widget-voice 로 (다른 스레드에서 부름) */
    static JSONObject voice(Context c, JSONObject body) {
        return post(c, null, "/functions/v1/widget-voice", "token", body);
    }

    /** 말로 남긴 기록을 확정하거나 되돌리고, 위젯을 새 상태로 그림 */
    static void said(final Context c, final String id, final String baby, final String label, final boolean undo) {
        new Thread(() -> {
            JSONObject r = null;
            for (int i = 0; i < 2 && r == null; i++) {
                try {
                    r = rpc(c, null, "widget_say_done", new JSONObject().put("p_id", id).put("p_baby", baby).put("p_undo", undo));
                } catch (Exception ignored) {
                }
            }
            SharedPreferences p = prefs(c);
            SharedPreferences.Editor e = p.edit();
            keep(p, e, r);
            boolean late = undo && r != null && !r.optBoolean("undone");
            e.putString("msg", !undo ? label + " 기록했어요" : r == null ? "연결이 안 돼서 못 되돌렸어요" : late ? "이미 기록됐어요. 앱에서 지울 수 있어요" : "되돌렸어요")
                    .putLong("msg_at", System.currentTimeMillis()).remove("undo_at").commit();
            render(c);
        }, "gia-said").start();
    }

    /** 엄마·아빠에게만(말로 기록은 부모만 됨). 자리가 좁을 때(타이머·되돌리기·고르는 줄)는 감춤 */
    private static void mic(Context c, RemoteViews v, int id, JSONObject can, boolean room, int accent) {
        boolean on = room && can != null && can.optBoolean("sleep");
        v.setViewVisibility(id, on ? View.VISIBLE : View.GONE);
        if (!on) return;
        v.setInt(id, "setColorFilter", accent);
        v.setOnClickPendingIntent(id, openVoice(c));
    }

    static PendingIntent action(Context c, String act, String kind) {
        Intent i = new Intent(c, GiaWidgetProvider.class).setAction(act).setData(Uri.parse("gia-widget://" + kind)).putExtra("kind", kind);
        if (ACT_TAP.equals(act) || ACT_UNDO.equals(act)) i.addFlags(Intent.FLAG_RECEIVER_FOREGROUND);   // 급한 줄로: 폰이 바빠도 누름이 밀리지 않게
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
