package com.giafamily.gia;

import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.os.Build;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * 앱 화면(JS)과 홈 화면 위젯을 잇는 부품. JS에서는 Capacitor.Plugins.GiaWidget 으로 부름.
 *   status()  → { placed: 붙여 둔 위젯 수, canPin: 앱에서 바로 붙일 수 있는지, platform, card: 수유 중 잠금화면 카드가 되는지 }
 *   configure({ url, key, token, baby, quick, name, boy })  위젯에 보여줄 것 저장 + 새로 그림
 *   clear()   나가기·탈퇴: 저장한 것 모두 지움
 *   pin()     휴대폰의 "홈 화면에 추가할까요?" 창 띄움
 *   refresh() 새로 받아 그림
 *   launch()  위젯의 마이크로 앱을 켰으면 { go: "voice" } (한 번만). 앱이 이미 떠 있었으면 'go' 이벤트로 알려줌
 */
@CapacitorPlugin(name = "GiaWidget")
public class GiaWidgetPlugin extends Plugin {

    @PluginMethod
    public void status(PluginCall call) {
        Context c = getContext();
        JSObject r = new JSObject();
        r.put("placed", GiaWidget.ids(c).length + GiaWidget.lockIds(c).length);
        r.put("canPin", Build.VERSION.SDK_INT >= 26 && AppWidgetManager.getInstance(c).isRequestPinAppWidgetSupported());
        r.put("platform", "android");
        r.put("card", Build.VERSION.SDK_INT >= 26);   // 수유 중 잠금화면 카드가 되는 앱
        r.put("baby", GiaWidget.picked(c));   // 위젯에서 이름을 눌러 바꾼 아기 (없으면 빈 글)
        call.resolve(r);
    }

    @PluginMethod
    public void configure(PluginCall call) {
        final Context c = getContext().getApplicationContext();
        String token = call.getString("token", "");
        if (token == null || token.isEmpty()) {
            call.reject("token");
            return;
        }
        GiaWidget.saveConfig(c, str(call, "url"), str(call, "key"), token, str(call, "baby"),
                Boolean.TRUE.equals(call.getBoolean("quick", false)), str(call, "name"), Boolean.TRUE.equals(call.getBoolean("boy", false)));
        reload(c);
        call.resolve();
    }

    @PluginMethod
    public void clear(PluginCall call) {
        Context c = getContext().getApplicationContext();
        GiaWidget.clearConfig(c);
        GiaWidget.render(c);
        call.resolve();
    }

    @PluginMethod
    public void pin(PluginCall call) {
        Context c = getContext();
        boolean ok = false;
        try {
            AppWidgetManager m = AppWidgetManager.getInstance(c);
            if (Build.VERSION.SDK_INT >= 26 && m.isRequestPinAppWidgetSupported()) {
                ok = m.requestPinAppWidget(new ComponentName(c, GiaWidgetProvider.class), null, null);
            }
        } catch (Exception ignored) {
        }
        JSObject r = new JSObject();
        r.put("ok", ok);
        call.resolve(r);
    }

    @PluginMethod
    public void refresh(PluginCall call) {
        reload(getContext().getApplicationContext());
        call.resolve();
    }

    @PluginMethod
    public void launch(PluginCall call) {
        JSObject r = new JSObject();
        r.put("go", take(getActivity() == null ? null : getActivity().getIntent()));
        call.resolve(r);
    }

    @Override
    protected void handleOnNewIntent(Intent intent) {
        super.handleOnNewIntent(intent);
        String go = take(intent);
        if (go.isEmpty()) return;
        JSObject r = new JSObject();
        r.put("go", go);
        notifyListeners("go", r, true);
    }

    /** 어디로 갈지 한 번만 꺼냄. '최근 앱'에서 다시 켠 것이면 무시(예전 누름이 되살아나지 않게) */
    private static String take(Intent i) {
        if (i == null || (i.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0) return "";
        String go = i.getStringExtra(GiaWidget.EXTRA_GO);
        i.removeExtra(GiaWidget.EXTRA_GO);
        return go == null ? "" : go;
    }

    private static String str(PluginCall call, String k) {
        String v = call.getString(k, "");
        return v == null ? "" : v;
    }

    private static void reload(final Context c) {
        if (!GiaWidget.ready(c)) return;
        GiaWidget.render(c);
        new Thread(() -> {
            try {
                if (!GiaWidget.fetch(c, null)) GiaWidget.refresh(c);   // 앱이 막 뒤로 가서 인터넷이 막혔으면 '작업'으로 다시
                GiaWidget.render(c);
            } catch (Throwable ignored) {
            }
        }, "gia-widget").start();
    }
}
