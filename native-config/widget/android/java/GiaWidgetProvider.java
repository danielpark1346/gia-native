package com.giafamily.gia;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;

/**
 * 홈 화면 위젯이 받는 신호: 휴대폰의 새로 고침(30분마다·붙였을 때), 칸 누름, 되돌리기, 1분 알람.
 * 서버를 부르는 일은 화면을 멈추지 않게 다른 스레드에서 하고, 끝나면 위젯을 다시 그림.
 */
public class GiaWidgetProvider extends AppWidgetProvider {

    @Override
    public void onReceive(Context context, Intent intent) {
        final Context c = context.getApplicationContext();
        final String act = intent.getAction();
        if (GiaWidget.ACT_TAP.equals(act)) {
            final String kind = intent.getStringExtra("kind");
            run(c, () -> GiaWidget.tap(c, kind));
        } else if (GiaWidget.ACT_UNDO.equals(act)) {
            run(c, () -> GiaWidget.undo(c));
        } else if (GiaWidget.ACT_REFRESH.equals(act)) {
            run(c, () -> GiaWidget.fetch(c));
        } else if (GiaWidget.ACT_TICK.equals(act)) {
            if (GiaWidget.stale(c)) run(c, () -> GiaWidget.fetch(c));
            else GiaWidget.render(c);
        } else {
            super.onReceive(context, intent);
        }
    }

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        final Context c = context.getApplicationContext();
        GiaWidget.render(c);                      // 저장해 둔 것으로 먼저 그리고
        run(c, () -> GiaWidget.fetch(c));         // 새로 받아 다시 그림
    }

    @Override
    public void onDisabled(Context context) {   // 마지막 위젯을 지움 → 알람도 끔
        GiaWidget.cancel(context.getApplicationContext(), GiaWidget.ACT_TICK);
        GiaWidget.cancel(context.getApplicationContext(), GiaWidget.ACT_REFRESH);
    }

    private void run(final Context c, final Runnable job) {
        final PendingResult pending = goAsync();
        new Thread(() -> {
            try {
                job.run();
            } catch (Throwable ignored) {
            }
            try {
                GiaWidget.render(c);
            } catch (Throwable ignored) {
            }
            pending.finish();
        }, "gia-widget").start();
    }
}
