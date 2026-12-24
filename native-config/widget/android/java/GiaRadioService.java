package com.giafamily.gia;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.graphics.BitmapFactory;
import android.media.AudioManager;
import android.media.MediaMetadata;
import android.media.session.MediaSession;
import android.media.session.PlaybackState;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.SystemClock;

import androidx.annotation.NonNull;
import androidx.media3.common.AudioAttributes;
import androidx.media3.common.C;
import androidx.media3.common.MediaItem;
import androidx.media3.common.PlaybackException;
import androidx.media3.common.Player;
import androidx.media3.exoplayer.ExoPlayer;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * 라디오를 앱 밖에서도 트는 곳. 앱을 꺼도 계속 나오고, 상태표시줄·잠금화면에 이전 · 재생/정지 · 다음 · 소리 − · 소리 ＋ 가 뜸.
 * - 한 번에 하나만. 끊기면 1초 → 3초 → 7초 → 15초 뒤에 다시 잇고, 그래도 안 되면 '지금은 안 나와요'
 * - 방송사 채널(gia:…)은 서버(gia-radio)에 지금 열리는 주소를 물어서 틂. 로그인 정보가 아니라 라디오 전용 표(pass)만 씀
 * - 화면(JS)에는 GiaRadioPlugin 이 상태를 알려 줌
 */
public class GiaRadioService extends Service {
    static final String PLAY = "gia.radio.PLAY", TOGGLE = "gia.radio.TOGGLE", STOP = "gia.radio.STOP", NEXT = "gia.radio.NEXT", PREV = "gia.radio.PREV", DOWN = "gia.radio.DOWN", UP = "gia.radio.UP";
    private static final String CHANNEL = "gia_radio";
    private static final int ID = 7301;
    private static final long[] WAITS = {1000, 3000, 7000, 15000};

    interface Listener {
        void changed(JSONObject state);
    }

    static GiaRadioService me;
    static Listener listener;

    private final Handler ui = new Handler(Looper.getMainLooper());
    private final ExecutorService net = Executors.newSingleThreadExecutor();
    private ExoPlayer player;
    private MediaSession session;
    private JSONArray list = new JSONArray();
    private int at = 0, tries = 0, seq = 0;
    private String state = "off";   // off · load · on · pause · fail (화면의 radio.js 와 같은 말)
    private String api = "", key = "", pass = "";
    private long end = 0;
    private String nowText = "";   // 지금 나오는 프로그램·곡
    private boolean held = false;

    // ───────── 시작과 끝 ─────────

    @Override
    public void onCreate() {
        super.onCreate();
        me = this;
        NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel ch = new NotificationChannel(CHANNEL, "라디오", NotificationManager.IMPORTANCE_LOW);
            ch.setDescription("라디오를 트는 동안 재생 단추를 보여 줘요");
            ch.setShowBadge(false);
            ch.setSound(null, null);
            nm.createNotificationChannel(ch);
        }
        player = new ExoPlayer.Builder(this).build();
        player.setAudioAttributes(new AudioAttributes.Builder().setUsage(C.USAGE_MEDIA).setContentType(C.AUDIO_CONTENT_TYPE_MUSIC).build(), true);   // 전화가 오면 스스로 멈췄다 이어 나옴
        player.setHandleAudioBecomingNoisy(true);   // 이어폰이 빠지면 멈춤
        player.setWakeMode(C.WAKE_MODE_NETWORK);
        player.addListener(new Player.Listener() {
            @Override
            public void onPlaybackStateChanged(int st) {
                if (st == Player.STATE_BUFFERING && "on".equals(state)) {
                    set("load");
                    watch(15000);
                } else if (st == Player.STATE_ENDED) {
                    again();
                }
            }

            @Override
            public void onIsPlayingChanged(boolean playing) {
                if (playing) {
                    tries = 0;
                    ui.removeCallbacks(late);
                    set("on");
                    ui.removeCallbacks(poll);
                    ui.post(poll);
                } else if ("on".equals(state) && player.getPlaybackState() == Player.STATE_READY) {
                    set("pause");   // 전화·이어폰 빠짐 등으로 휴대폰이 멈춘 것
                }
            }

            @Override
            public void onPlayerError(@NonNull PlaybackException e) {
                again();
            }
        });
        session = new MediaSession(this, "GiaRadio");
        session.setCallback(new MediaSession.Callback() {
            @Override
            public void onPlay() {
                resume();
            }

            @Override
            public void onPause() {
                pause();
            }

            @Override
            public void onStop() {
                stop();
            }

            @Override
            public void onSkipToNext() {
                step(1);
            }

            @Override
            public void onSkipToPrevious() {
                step(-1);
            }

            @Override
            public void onCustomAction(@NonNull String action, Bundle extras) {
                if (DOWN.equals(action)) nudge(-1);
                if (UP.equals(action)) nudge(1);
            }
        }, ui);
        session.setActive(true);
    }

    @Override
    public int onStartCommand(Intent i, int flags, int startId) {
        String a = i == null ? null : i.getAction();
        show();   // 시작하자마자 알림을 띄워야 안드로이드가 끄지 않음
        if (a == null || (list.length() == 0 && !PLAY.equals(a))) {
            stop();
            return START_NOT_STICKY;
        }
        switch (a) {
            case PLAY:
                try {
                    list = new JSONArray(i.getStringExtra("list"));
                } catch (Exception e) {
                    list = new JSONArray();
                }
                if (list.length() == 0) {
                    stop();
                    break;
                }
                at = Math.max(0, Math.min(list.length() - 1, i.getIntExtra("at", 0)));
                api = str(i, "api");
                key = str(i, "key");
                pass = str(i, "pass");
                tries = 0;
                start(false);
                break;
            case TOGGLE:
                if ("on".equals(state) || "load".equals(state)) pause();
                else resume();
                break;
            case NEXT:
                step(1);
                break;
            case PREV:
                step(-1);
                break;
            case DOWN:
                nudge(-1);
                break;
            case UP:
                nudge(1);
                break;
            default:
                stop();
        }
        return START_NOT_STICKY;
    }

    private static String str(Intent i, String k) {
        String v = i.getStringExtra(k);
        return v == null ? "" : v;
    }

    @Override
    public void onTaskRemoved(Intent root) {
        if (!"on".equals(state) && !"load".equals(state)) stop();   // 앱을 밀어서 꺼도 나오는 중이면 계속. 멈춰 있었으면 같이 정리
    }

    @Override
    public void onDestroy() {
        me = null;
        ui.removeCallbacksAndMessages(null);
        net.shutdownNow();
        player.release();
        session.setActive(false);
        session.release();
        state = "off";
        tell();
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent i) {
        return null;
    }

    // ───────── 틀기 ─────────

    private JSONObject now() {
        JSONObject o = list.optJSONObject(at);
        return o == null ? new JSONObject() : o;
    }

    private void start(boolean fresh) {
        final int q = ++seq;
        held = false;
        nowText = "";
        ui.removeCallbacks(late);
        player.stop();
        set("load");
        final String u = now().optString("url");
        if (!u.startsWith("gia:")) {
            open(u);
            return;
        }
        net.execute(() -> {
            String got = "", off = "";
            try {
                JSONObject r = post(new JSONObject().put("op", "url").put("id", u.substring(4)).put("fresh", fresh));
                got = r.optString("url");
                off = r.optString("off");
            } catch (Exception ignored) {
            }
            final String url = got;
            final boolean closed = "closed".equals(off);
            ui.post(() -> {
                if (q != seq) return;
                if (closed) set("fail");
                else if (url.isEmpty()) again();
                else open(url);
            });
        });
    }

    private void open(String url) {
        if (!url.startsWith("https://")) {
            set("fail");
            return;
        }
        MediaItem.Builder b = new MediaItem.Builder().setUri(Uri.parse(url));
        if (url.contains(".m3u8")) b.setMimeType("application/x-mpegURL");
        player.setMediaItem(b.build());
        player.prepare();
        player.play();
        watch(20000);
    }

    private JSONObject post(JSONObject body) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(api).openConnection();
        try {
            c.setConnectTimeout(8000);
            c.setReadTimeout(12000);
            c.setRequestMethod("POST");
            c.setDoOutput(true);
            c.setRequestProperty("Content-Type", "application/json");
            c.setRequestProperty("apikey", key);
            c.setRequestProperty("Authorization", "Bearer " + key);
            try (OutputStream o = c.getOutputStream()) {
                o.write(body.put("pass", pass).toString().getBytes(StandardCharsets.UTF_8));
            }
            try (InputStream in = c.getInputStream(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
                byte[] b = new byte[8192];
                int n;
                while ((n = in.read(b)) > 0) out.write(b, 0, n);
                return new JSONObject(new String(out.toByteArray(), StandardCharsets.UTF_8));
            }
        } finally {
            c.disconnect();
        }
    }

    /** 지금 나오는 프로그램·곡 이름을 1분마다 물어서 알림에 적음 */
    private final Runnable poll = new Runnable() {
        @Override
        public void run() {
            if (!"on".equals(state) || api.isEmpty() || pass.isEmpty()) return;
            final String k = now().optString("k", "");
            final int q = seq;
            if (k.isEmpty()) return;
            net.execute(() -> {
                String t = "";
                try {
                    JSONObject r = post(new JSONObject().put("op", "now").put("keys", new JSONArray().put(k))).optJSONObject("now");
                    JSONObject v = r == null ? null : r.optJSONObject(k);
                    if (v != null) t = v.optString("t", "");
                } catch (Exception ignored) {
                }
                final String got = t;
                ui.post(() -> {
                    if (q != seq || !"on".equals(state)) return;
                    if (!got.equals(nowText)) {
                        nowText = got;
                        show();
                    }
                    ui.removeCallbacks(this);
                    ui.postDelayed(this, 60000);
                });
            });
        }
    };

    private final Runnable late = this::again;
    private final Runnable retry = () -> start(true);

    private void watch(long ms) {
        ui.removeCallbacks(late);
        ui.postDelayed(late, ms);
    }

    /** 다시 잇기 */
    private void again() {
        ui.removeCallbacks(late);
        ui.removeCallbacks(retry);
        if ("off".equals(state) || "pause".equals(state)) return;
        if (tries >= WAITS.length) {
            seq++;
            player.stop();
            set("fail");
            return;
        }
        set("load");
        ui.postDelayed(retry, WAITS[tries++]);
    }

    void pause() {
        if ("off".equals(state)) return;
        seq++;
        ui.removeCallbacks(late);
        ui.removeCallbacks(retry);
        set("pause");
        player.stop();   // 실시간 방송이라 이어 받을 것이 없음. 다시 틀면 지금 방송부터
    }

    void resume() {
        if (list.length() == 0) return;
        tries = 0;
        start("fail".equals(state));
    }

    void step(int d) {
        if (list.length() < 2) return;
        at = (at + d + list.length()) % list.length();
        tries = 0;
        start(false);
    }

    void stop() {
        seq++;
        ui.removeCallbacksAndMessages(null);
        end = 0;
        player.stop();
        set("off");
        if (Build.VERSION.SDK_INT >= 24) stopForeground(STOP_FOREGROUND_REMOVE);
        else stopForeground(true);
        stopSelf();
    }

    /** 말로 기록하는 동안 잠깐 멈춤 */
    void hold(boolean on) {
        if (on && ("on".equals(state) || "load".equals(state))) {
            pause();
            held = true;
        } else if (!on && held) {
            held = false;
            resume();
        }
    }

    // ───────── 소리 크기: 휴대폰의 음악 소리를 그대로 바꿈 ─────────

    private static AudioManager am(Context c) {
        return (AudioManager) c.getSystemService(AUDIO_SERVICE);
    }

    static double volume(Context c) {
        AudioManager a = am(c);
        return a.getStreamVolume(AudioManager.STREAM_MUSIC) / (double) Math.max(1, a.getStreamMaxVolume(AudioManager.STREAM_MUSIC));
    }

    static void volume(Context c, double v) {
        AudioManager a = am(c);
        try {
            a.setStreamVolume(AudioManager.STREAM_MUSIC, (int) Math.round(Math.max(0, Math.min(1, v)) * a.getStreamMaxVolume(AudioManager.STREAM_MUSIC)), 0);
        } catch (SecurityException ignored) {   // 방해 금지 중에는 못 바꾸는 휴대폰이 있음
        }
    }

    private void nudge(int d) {
        try {
            am(this).adjustStreamVolume(AudioManager.STREAM_MUSIC, d > 0 ? AudioManager.ADJUST_RAISE : AudioManager.ADJUST_LOWER, AudioManager.FLAG_SHOW_UI);
        } catch (SecurityException ignored) {
        }
        tell();
    }

    // ───────── 저절로 끄기: 마지막 20초 동안 소리를 줄이며 ─────────

    void sleep(int min) {
        ui.removeCallbacks(fade);
        player.setVolume(1f);
        end = min > 0 ? System.currentTimeMillis() + min * 60000L : 0;
        if (end > 0) ui.postDelayed(fade, Math.max(0, min * 60000L - 20000));
        tell();
    }

    private final Runnable fade = new Runnable() {
        @Override
        public void run() {
            long left = end - System.currentTimeMillis();
            if (end == 0) return;
            if (left <= 0) {
                stop();
                return;
            }
            player.setVolume(Math.max(0.05f, Math.min(1f, left / 20000f)));
            ui.postDelayed(this, 500);
        }
    };

    // ───────── 알리기 ─────────

    private void set(String s) {
        state = s;
        tell();
        ui.removeCallbacks(idle);
        if ("off".equals(s)) return;
        show();
        if ("pause".equals(s) || "fail".equals(s)) ui.postDelayed(idle, 10 * 60000L);
    }

    private final Runnable idle = this::stop;   // 멈춘 채 10분이 지나면 알림까지 정리(전화가 끝나 이어 나오면 취소됨)

    private void tell() {
        if (listener != null) listener.changed(json(this));
    }

    static JSONObject json(Context c) {
        JSONObject o = new JSONObject();
        try {
            GiaRadioService m = me;
            o.put("s", m == null ? "off" : m.state).put("vol", volume(c));
            if (m != null && !"off".equals(m.state)) o.put("at", m.at).put("url", m.now().optString("url")).put("list", m.list).put("end", m.end);
        } catch (Exception ignored) {
        }
        return o;
    }

    private PendingIntent act(String a) {
        Intent i = new Intent(this, GiaRadioService.class).setAction(a);
        int f = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
        return Build.VERSION.SDK_INT >= 26 ? PendingIntent.getForegroundService(this, a.hashCode(), i, f) : PendingIntent.getService(this, a.hashCode(), i, f);
    }

    private Notification.Action btn(int icon, String t, String a) {
        return new Notification.Action.Builder(android.graphics.drawable.Icon.createWithResource(this, icon), t, act(a)).build();
    }

    private void show() {
        boolean run = "on".equals(state) || "load".equals(state), many = list.length() > 1;
        String name = now().optString("name", "Gia 라디오");
        String sub = "on".equals(state) ? (nowText.isEmpty() ? now().optString("desc", "라디오") : nowText) : "load".equals(state) ? "여는 중이에요…" : "fail".equals(state) ? "지금은 안 나와요" : "멈췄어요";
        long can = PlaybackState.ACTION_PLAY | PlaybackState.ACTION_PAUSE | PlaybackState.ACTION_PLAY_PAUSE | PlaybackState.ACTION_STOP | (many ? PlaybackState.ACTION_SKIP_TO_NEXT | PlaybackState.ACTION_SKIP_TO_PREVIOUS : 0);
        int st = "on".equals(state) ? PlaybackState.STATE_PLAYING : "load".equals(state) ? PlaybackState.STATE_BUFFERING : "fail".equals(state) ? PlaybackState.STATE_ERROR : PlaybackState.STATE_PAUSED;
        PlaybackState.Builder ps = new PlaybackState.Builder().setActions(can).setState(st, PlaybackState.PLAYBACK_POSITION_UNKNOWN, 1f, SystemClock.elapsedRealtime())
                .addCustomAction(DOWN, "소리 작게", R.drawable.gia_radio_down).addCustomAction(UP, "소리 크게", R.drawable.gia_radio_up);   // 안드로이드 13부터는 알림의 단추를 여기서 가져감
        if ("fail".equals(state)) ps.setErrorMessage("지금은 안 나와요");
        session.setPlaybackState(ps.build());
        session.setMetadata(new MediaMetadata.Builder().putString(MediaMetadata.METADATA_KEY_TITLE, name).putString(MediaMetadata.METADATA_KEY_ARTIST, sub).putString(MediaMetadata.METADATA_KEY_ALBUM, "Gia 라디오")
                .putLong(MediaMetadata.METADATA_KEY_DURATION, -1).putBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART, art()).build());

        Intent app = new Intent(this, MainActivity.class).setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(this, CHANNEL) : new Notification.Builder(this);
        b.setSmallIcon(R.drawable.gia_radio_small).setContentTitle(name).setContentText(sub).setLargeIcon(art()).setShowWhen(false).setOnlyAlertOnce(true).setOngoing(run)
                .setVisibility(Notification.VISIBILITY_PUBLIC).setCategory(Notification.CATEGORY_TRANSPORT)
                .setContentIntent(PendingIntent.getActivity(this, 1, app, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE)).setDeleteIntent(act(STOP))
                .addAction(btn(R.drawable.gia_radio_prev, "이전 방송", PREV)).addAction(run ? btn(R.drawable.gia_radio_stop, "정지", TOGGLE) : btn(R.drawable.gia_radio_play, "재생", TOGGLE))
                .addAction(btn(R.drawable.gia_radio_next, "다음 방송", NEXT)).addAction(btn(R.drawable.gia_radio_down, "소리 작게", DOWN)).addAction(btn(R.drawable.gia_radio_up, "소리 크게", UP))
                .setStyle(new Notification.MediaStyle().setMediaSession(session.getSessionToken()).setShowActionsInCompactView(0, 1, 2));
        if (Build.VERSION.SDK_INT >= 31) b.setForegroundServiceBehavior(Notification.FOREGROUND_SERVICE_IMMEDIATE);
        Notification n = b.build();
        try {
            if (Build.VERSION.SDK_INT >= 29) startForeground(ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
            else startForeground(ID, n);
        } catch (Exception e) {   // 뒤에서 새로 시작하는 것을 막는 휴대폰: 알림만 바꿔 둠
            ((NotificationManager) getSystemService(NOTIFICATION_SERVICE)).notify(ID, n);
        }
    }

    private android.graphics.Bitmap artBitmap;

    private android.graphics.Bitmap art() {
        if (artBitmap == null) artBitmap = BitmapFactory.decodeResource(getResources(), R.mipmap.ic_launcher);
        return artBitmap;
    }
}
