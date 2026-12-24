package com.giafamily.gia;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.res.ColorStateList;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.UUID;

/**
 * 위젯의 마이크: 앱을 열지 않고 홈 화면 위에 작은 창만 띄워 바로 듣고 기록.
 * 듣기(휴대폰의 음성 인식) → 글을 서버 widget-voice 로 → "분유 80ml 기록했어요 [되돌리기]" → 저절로 닫힘.
 * - 소리는 저장하지 않음. 로그인 정보 대신 위젯 열쇠만 씀
 * - 빠진 것이 있으면 되묻고 다시 들음("몇 ml 먹었나요?"), 평소와 다르면 확인받음
 * - 기록은 창이 닫힐 때 확정. 그 전에 '되돌리기'를 누르면 남지 않음. 휴대폰이 꺼져도 1분 안에 서버가 확정
 */
public class GiaVoiceActivity extends Activity implements RecognitionListener {
    private static final int ASK_MIC = 71;
    private final Handler ui = new Handler(Looper.getMainLooper());
    private SpeechRecognizer sr;
    private TextView title, sub, left, right;
    private ImageView mic;
    private int accent, ink, subInk, pill;
    private String prev = "", saved = "", savedBaby = "", savedLabel = "";
    private JSONArray lastAlts;
    private String lastPrev = "";
    private boolean closed, listening, sending, settled, asked;
    private int turn;

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        boolean boy = GiaWidget.prefs(this).getBoolean("boy", false);
        accent = getColor(boy ? R.color.gia_widget_accent_boy : R.color.gia_widget_accent);
        ink = getColor(R.color.gia_widget_ink);
        subInk = getColor(R.color.gia_widget_sub);
        pill = getColor(R.color.gia_widget_pill);
        build();
        begin();
    }

    @Override
    protected void onNewIntent(Intent i) {   // 창이 떠 있는데 위젯을 또 누름: 앞의 것은 확정하고 새로 들음
        super.onNewIntent(i);
        settle(false);
        prev = "";
        begin();
    }

    // ───────── 화면 ─────────

    private int dp(float v) {
        return Math.round(v * getResources().getDisplayMetrics().density);
    }

    private GradientDrawable round(int color, float r) {
        GradientDrawable g = new GradientDrawable();
        g.setColor(color);
        g.setCornerRadius(dp(r));
        return g;
    }

    private TextView text(float sp, int color, boolean bold) {
        TextView t = new TextView(this);
        t.setTextSize(sp);
        t.setTextColor(color);
        if (bold) t.setTypeface(Typeface.DEFAULT_BOLD);
        return t;
    }

    private TextView button() {
        TextView t = text(15, ink, true);
        t.setGravity(Gravity.CENTER);
        t.setMinHeight(dp(48));
        t.setPadding(dp(16), 0, dp(16), 0);
        return t;
    }

    private void build() {
        FrameLayout root = new FrameLayout(this);
        root.setFitsSystemWindows(true);
        root.setOnClickListener(v -> finish());   // 바깥을 누르면 닫힘
        LinearLayout card = new LinearLayout(this);
        card.setOrientation(LinearLayout.VERTICAL);
        card.setPadding(dp(20), dp(20), dp(20), dp(16));
        card.setBackground(round(getColor(R.color.gia_widget_card), 26));
        card.setElevation(dp(8));
        card.setClickable(true);

        LinearLayout row = new LinearLayout(this);
        row.setGravity(Gravity.CENTER_VERTICAL);
        mic = new ImageView(this);
        mic.setImageResource(R.drawable.gia_widget_mic);
        mic.setImageTintList(ColorStateList.valueOf(Color.WHITE));
        mic.setPadding(dp(12), dp(12), dp(12), dp(12));
        mic.setBackground(round(accent, 26));
        mic.setContentDescription("다시 말하기");
        mic.setOnClickListener(v -> {
            if (!listening && !sending) {
                settle(false);
                begin();
            }
        });
        row.addView(mic, new LinearLayout.LayoutParams(dp(52), dp(52)));
        LinearLayout tx = new LinearLayout(this);
        tx.setOrientation(LinearLayout.VERTICAL);
        tx.setPadding(dp(14), 0, 0, 0);
        title = text(17, ink, true);
        title.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);
        sub = text(14, subInk, false);
        sub.setPadding(0, dp(3), 0, 0);
        tx.addView(title);
        tx.addView(sub);
        row.addView(tx, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1));
        card.addView(row);

        LinearLayout btns = new LinearLayout(this);
        btns.setPadding(0, dp(16), 0, 0);
        left = button();
        right = button();
        LinearLayout.LayoutParams l = new LinearLayout.LayoutParams(0, dp(48), 1), r = new LinearLayout.LayoutParams(0, dp(48), 1);
        r.leftMargin = dp(8);
        btns.addView(left, l);
        btns.addView(right, r);
        card.addView(btns);

        FrameLayout.LayoutParams p = new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.BOTTOM);
        p.setMargins(dp(12), dp(12), dp(12), dp(20));
        root.addView(card, p);
        setContentView(root);
    }

    private void set(TextView b, String t, boolean main, Runnable go) {
        b.setVisibility(t == null ? View.GONE : View.VISIBLE);
        if (t == null) return;
        b.setText(t);
        b.setTextColor(main ? Color.WHITE : ink);
        b.setBackground(round(main ? accent : pill, 16));
        b.setOnClickListener(v -> go.run());
    }

    private void show(String t, String s) {
        title.setText(t);
        sub.setText(s == null ? "" : s);
        sub.setVisibility(s == null || s.isEmpty() ? View.GONE : View.VISIBLE);
    }

    private void pulse(boolean on) {
        mic.animate().cancel();
        mic.setScaleX(1f);
        mic.setScaleY(1f);
        mic.setAlpha(on ? 1f : 0.55f);
    }

    /** 잘 안 됐을 때: 다시 말하거나 앱에서 */
    private void sorry(String t, String s) {
        listening = false;
        sending = false;
        pulse(false);
        show(t, s);
        set(left, "앱에서 하기", false, this::openApp);
        set(right, "다시 말하기", true, this::begin);
    }

    private void openApp() {
        try {
            Intent i = getPackageManager().getLaunchIntentForPackage(getPackageName());
            if (i != null) {
                i.putExtra(GiaWidget.EXTRA_GO, "voice");
                i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
                startActivity(i);
            }
        } catch (Exception ignored) {
        }
        finish();
    }

    // ───────── 듣기 ─────────

    private void begin() {
        ui.removeCallbacksAndMessages(null);
        if (GiaWidget.prefs(this).getString("token", "").isEmpty()) {
            sorry("Gia 앱을 한 번 열어 주세요", "위젯이 아직 준비되지 않았어요.");
            return;
        }
        if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            if (asked) {
                sorry("마이크를 쓸 수 없어요", "휴대폰 설정에서 Gia의 마이크를 허용해 주세요.");
                return;
            }
            asked = true;
            show("마이크를 허용해 주세요", "말한 것을 글로 바꿔 기록해요. 소리는 저장하지 않아요.");
            set(left, "닫기", false, this::finish);
            set(right, null, false, null);
            requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, ASK_MIC);
            return;
        }
        if (!SpeechRecognizer.isRecognitionAvailable(this)) {
            sorry("음성 인식을 쓸 수 없는 휴대폰이에요", "앱에서 글로 적어 주세요.");
            return;
        }
        listen();
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] p, int[] r) {
        if (code != ASK_MIC || closed) return;
        begin();
    }

    private void listen() {
        stopListening();
        try {
            sr = SpeechRecognizer.createSpeechRecognizer(this);
            sr.setRecognitionListener(this);
            Intent i = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
            i.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
            i.putExtra(RecognizerIntent.EXTRA_LANGUAGE, "ko-KR");
            i.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true);
            i.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 5);
            i.putExtra(RecognizerIntent.EXTRA_CALLING_PACKAGE, getPackageName());
            listening = true;
            pulse(true);
            if (prev.isEmpty()) show("듣고 있어요", "\"분유 80 먹었어\"처럼 말해 주세요");
            set(left, "닫기", false, this::finish);
            set(right, null, false, null);
            sr.startListening(i);
        } catch (Exception e) {
            sorry("마이크를 켜지 못했어요", "다시 눌러 주세요.");
        }
    }

    private void stopListening() {
        listening = false;
        if (sr == null) return;
        try {
            sr.setRecognitionListener(null);
            sr.destroy();
        } catch (Exception ignored) {
        }
        sr = null;
    }

    private static ArrayList<String> words(Bundle b) {
        ArrayList<String> l = b == null ? null : b.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
        return l == null ? new ArrayList<>() : l;
    }

    @Override
    public void onPartialResults(Bundle b) {
        ArrayList<String> l = words(b);
        if (listening && !l.isEmpty() && !l.get(0).trim().isEmpty()) {
            sub.setVisibility(View.VISIBLE);
            sub.setText(l.get(0));
        }
    }

    @Override
    public void onResults(Bundle b) {
        if (!listening || closed) return;
        ArrayList<String> l = words(b);
        stopListening();
        JSONArray a = new JSONArray();
        for (String s : l) if (s != null && !s.trim().isEmpty()) a.put(s.trim());
        if (a.length() == 0) {
            sorry("잘 못 들었어요", "조금 더 가까이에서 말해 주세요.");
            return;
        }
        send(a, prev, false);
    }

    @Override
    public void onError(int code) {
        if (!listening || closed) return;
        stopListening();
        if (code == SpeechRecognizer.ERROR_NETWORK || code == SpeechRecognizer.ERROR_NETWORK_TIMEOUT) sorry("인터넷이 연결되지 않았어요", "연결을 확인하고 다시 말해 주세요.");
        else if (code == SpeechRecognizer.ERROR_AUDIO || code == SpeechRecognizer.ERROR_RECOGNIZER_BUSY) sorry("지금은 마이크를 쓸 수 없어요", "통화 중이거나 다른 앱이 쓰고 있을 수 있어요.");
        else sorry("잘 못 들었어요", "다시 말하기를 눌러 주세요.");
    }

    @Override
    public void onRmsChanged(float db) {   // 말소리에 맞춰 마이크가 살짝 커짐
        if (!listening) return;
        float s = 1f + Math.max(0f, Math.min(10f, db)) / 70f;
        mic.animate().scaleX(s).scaleY(s).setDuration(90).start();
    }

    @Override
    public void onReadyForSpeech(Bundle b) {
    }

    @Override
    public void onBeginningOfSpeech() {
    }

    @Override
    public void onBufferReceived(byte[] b) {
    }

    @Override
    public void onEndOfSpeech() {
    }

    @Override
    public void onEvent(int t, Bundle b) {
    }

    // ───────── 기록 ─────────

    private void send(JSONArray alts, String before, boolean sure) {
        sending = true;
        final int my = ++turn;
        final String id = UUID.randomUUID().toString(), baby = GiaWidget.currentBaby(this);
        lastAlts = alts;
        lastPrev = before;
        pulse(false);
        show("기록하는 중", alts.optString(0));
        set(left, "닫기", false, this::finish);
        set(right, null, false, null);
        final android.content.Context c = getApplicationContext();
        new Thread(() -> {
            JSONObject b = new JSONObject();
            try {
                b.put("id", id).put("baby", baby).put("alts", alts).put("prev", before).put("sure", sure);
            } catch (Exception ignored) {
            }
            JSONObject r = GiaWidget.voice(c, b);
            if (r == null) r = GiaWidget.voice(c, b);   // 같은 번호로 한 번 더: 두 번 기록되지 않음
            final JSONObject got = r;
            ui.post(() -> {
                if (closed || my != turn) {   // 답이 오기 전에 창을 닫음: 말은 끝까지 한 것이므로 기록은 남기고 위젯에 알려줌
                    if (got != null && got.optBoolean("did")) GiaWidget.said(c, id, got.optString("baby", baby), got.optString("label"), false);
                    return;
                }
                answer(got, id, baby);
            });
        }, "gia-voice").start();
    }

    private void answer(JSONObject r, String id, String baby) {
        sending = false;
        if (r == null) {
            sorry("연결이 안 돼서 못 남겼어요", "인터넷을 확인하고 다시 말해 주세요.");
            return;
        }
        if (!r.optBoolean("ok")) {
            String why = r.optString("why");
            sorry("role".equals(why) ? "엄마·아빠만 기록할 수 있어요" : "rate".equals(why) ? "잠시 뒤에 다시 해 주세요" : "error".equals(why) ? "잠깐 문제가 생겼어요" : "Gia 앱을 한 번 열어 주세요", "");
            return;
        }
        if (r.optBoolean("did")) {
            saved = id;
            savedBaby = r.optString("baby", baby);
            savedLabel = r.optString("label");
            settled = false;
            prev = "";
            String who = r.optString("who"), when = r.optString("when");
            show(savedLabel + " 기록했어요", (who.isEmpty() ? "" : who + " · ") + when);
            mic.setAlpha(1f);
            set(left, "되돌리기", false, () -> {
                settle(true);
                show("되돌렸어요", "기록하지 않았어요.");
                set(left, null, false, null);
                set(right, null, false, null);
                ui.postDelayed(this::finish, 1200);
            });
            set(right, "확인", true, this::finish);
            ui.postDelayed(this::finish, 4500);
            return;
        }
        String text = r.optString("text"), ask = r.optString("ask"), confirm = r.optString("confirm");
        if (!confirm.isEmpty()) {
            show(r.optString("label") + " 기록할까요?", confirm);
            set(left, "다시 말하기", false, () -> {
                prev = "";
                begin();
            });
            set(right, "기록하기", true, () -> send(lastAlts, lastPrev, true));
            return;
        }
        if (!ask.isEmpty() && prev.isEmpty()) {   // 빠진 것 한 번만 되묻고 바로 이어서 들음
            prev = text;
            show(ask, "\"" + text + "\"");
            ui.postDelayed(this::begin, 700);
            return;
        }
        prev = "";
        sorry(ask.isEmpty() ? "무엇을 기록할지 못 알아들었어요" : ask, "\"" + text + "\"");
    }

    /** 방금 기록한 것을 확정하거나 되돌림 (한 번만) */
    private void settle(boolean undo) {
        ui.removeCallbacksAndMessages(null);
        if (saved.isEmpty() || settled) return;
        settled = true;
        GiaWidget.said(getApplicationContext(), saved, savedBaby, savedLabel, undo);
        saved = "";
    }

    @Override
    protected void onStop() {
        super.onStop();
        if (!isChangingConfigurations() && !isFinishing() && !(asked && checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED)) finish();   // 홈으로 가거나 화면이 꺼지면 마이크를 켜 두지 않음
    }

    @Override
    public void finish() {
        closed = true;
        stopListening();
        settle(false);
        super.finish();
        overridePendingTransition(0, android.R.anim.fade_out);
    }

    @Override
    protected void onDestroy() {
        closed = true;
        stopListening();
        settle(false);
        super.onDestroy();
    }
}
