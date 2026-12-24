package com.giafamily.gia;

import android.content.Context;
import android.content.Intent;
import android.os.Build;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONObject;

/**
 * 화면(src/radio.js)과 라디오 서비스를 잇는 부품. JS에서는 Capacitor.Plugins.GiaRadio
 *   play({ list: [{ name, url, desc }], at, api, key, pass }) · pause() · resume() · stop() · step({ d }) · hold({ on }) · sleep({ min }) · volume({ v }) · state()
 *   addListener('state', s => …)  s = { s: off|load|on|pause|fail, at, url, list, end, vol }
 */
@CapacitorPlugin(name = "GiaRadio")
public class GiaRadioPlugin extends Plugin {

    @Override
    public void load() {
        GiaRadioService.listener = o -> {
            try {
                notifyListeners("state", new JSObject(o.toString()));
            } catch (Exception ignored) {
            }
        };
    }

    @Override
    protected void handleOnDestroy() {
        GiaRadioService.listener = null;   // 화면은 꺼져도 라디오는 계속 나옴
    }

    private Context app() {
        return getContext().getApplicationContext();
    }

    private void answer(PluginCall call) {
        try {
            JSONObject o = GiaRadioService.json(app());
            call.resolve(new JSObject(o.toString()));
        } catch (Exception e) {
            call.resolve(new JSObject());
        }
    }

    private interface Job {
        void run(GiaRadioService s);
    }

    private void with(PluginCall call, Job j) {
        getBridge().executeOnMainThread(() -> {
            GiaRadioService s = GiaRadioService.me;
            if (s != null) j.run(s);
            answer(call);
        });
    }

    @PluginMethod
    public void play(PluginCall call) {
        JSArray l = call.getArray("list");
        if (l == null || l.length() == 0) {
            call.reject("list");
            return;
        }
        Intent i = new Intent(app(), GiaRadioService.class).setAction(GiaRadioService.PLAY).putExtra("list", l.toString()).putExtra("at", call.getInt("at", 0))
                .putExtra("api", call.getString("api", "")).putExtra("key", call.getString("key", "")).putExtra("pass", call.getString("pass", ""));
        try {
            if (Build.VERSION.SDK_INT >= 26) app().startForegroundService(i);
            else app().startService(i);
            call.resolve();
        } catch (Exception e) {
            call.reject("start: " + e.getMessage());
        }
    }

    @PluginMethod
    public void pause(PluginCall call) {
        with(call, GiaRadioService::pause);
    }

    @PluginMethod
    public void resume(PluginCall call) {
        with(call, GiaRadioService::resume);
    }

    @PluginMethod
    public void stop(PluginCall call) {
        with(call, GiaRadioService::stop);
    }

    @PluginMethod
    public void step(PluginCall call) {
        final int d = call.getInt("d", 1);
        with(call, s -> s.step(d));
    }

    @PluginMethod
    public void hold(PluginCall call) {
        final boolean on = Boolean.TRUE.equals(call.getBoolean("on", false));
        with(call, s -> s.hold(on));
    }

    @PluginMethod
    public void sleep(PluginCall call) {
        final int min = call.getInt("min", 0);
        with(call, s -> s.sleep(min));
    }

    @PluginMethod
    public void volume(PluginCall call) {
        Double v = call.getDouble("v");
        if (v != null) GiaRadioService.volume(app(), v);
        answer(call);
    }

    @PluginMethod
    public void state(PluginCall call) {
        answer(call);
    }
}
