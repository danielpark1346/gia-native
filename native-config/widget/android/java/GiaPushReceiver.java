package com.giafamily.gia;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/**
 * 서버가 "기록이 바뀌었어요"라고 조용히 보낸 신호(gw=1)를 받아 위젯을 새로 고침. 알림은 뜨지 않음.
 * 구글 푸시가 앱에 닿을 때 나는 방송을 옆에서 같이 듣는 것이라, 원래 알림(채팅·기록)은 하던 대로 앱의 푸시 부품이 처리함.
 */
public class GiaPushReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        try {
            if (intent == null || !"1".equals(intent.getStringExtra("gw"))) return;
            Context c = context.getApplicationContext();
            if (GiaWidget.ids(c).length + GiaWidget.lockIds(c).length == 0) return;   // 위젯을 안 붙였음
            GiaWidget.pushed(c);
        } catch (Throwable ignored) {
        }
    }
}
