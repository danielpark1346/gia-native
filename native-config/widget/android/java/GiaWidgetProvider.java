package com.giafamily.gia;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;

/**
 * 홈 화면 위젯이 받는 신호: 휴대폰의 새로 고침(30분마다·붙였을 때), 칸 누름, 되돌리기, 1분 알람.
 * 서버를 부르는 일은 여기서 하지 않고 GiaWidgetJob 이 함(안드로이드 15부터 뒤에 있는 앱은 '작업' 안에서만 인터넷을 쓸 수 있음).
 */
public class GiaWidgetProvider extends AppWidgetProvider {

    @Override
    public void onReceive(Context context, Intent intent) {
        final Context c = context.getApplicationContext();
        final String act = intent.getAction();
        if (GiaWidget.ACT_TAP.equals(act)) {
            GiaWidget.tap(c, intent.getStringExtra("kind"));   // 줄에 적고 보내는 작업(GiaWidgetJob)을 바로 돌림
            GiaWidget.render(c);                               // 바뀐 모습부터 보여줌(서버 답을 기다리지 않음)
        } else if (GiaWidget.ACT_UNDO.equals(act)) {
            GiaWidget.undo(c);
            GiaWidget.render(c);
        } else if (GiaWidget.ACT_CARD_OFF.equals(act)) {
            GiaFeedCard.off(c);
        } else if (GiaWidget.ACT_REFRESH.equals(act)) {
            GiaWidget.refresh(c);
        } else if (GiaWidget.ACT_TICK.equals(act)) {
            GiaWidget.expire(c);
            if (GiaWidget.stale(c)) GiaWidget.refresh(c);
            GiaWidget.render(c);
        } else {
            super.onReceive(context, intent);
        }
    }

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        final Context c = context.getApplicationContext();
        GiaWidget.render(c);    // 저장해 둔 것으로 먼저 그리고
        GiaWidget.refresh(c);   // 새로 받아 다시 그림
    }

    @Override
    public void onAppWidgetOptionsChanged(Context context, AppWidgetManager manager, int id, android.os.Bundle options) {   // 크기를 바꿈 → 그 크기에 맞는 모양으로
        GiaWidget.render(context.getApplicationContext());
    }

    @Override
    public void onDisabled(Context context) {   // 이 종류의 마지막 위젯을 지움 → 남은 위젯이 없으면 알람도 끔
        GiaWidget.render(context.getApplicationContext());
    }
}
