package com.giafamily.gia;

import androidx.annotation.NonNull;

import com.capacitorjs.plugins.pushnotifications.MessagingService;
import com.google.firebase.messaging.RemoteMessage;

/**
 * 구글 푸시를 받는 곳. 서버가 "기록이 바뀌었어요"라고 조용히 보낸 신호(gw=1)면 위젯만 새로 그리고(알림은 안 뜸),
 * 그 밖의 알림(채팅·기록)은 원래대로 앱의 푸시 부품(Capacitor)에 넘김.
 */
public class GiaMessagingService extends MessagingService {
    @Override
    public void onMessageReceived(@NonNull RemoteMessage message) {
        if (!"1".equals(message.getData().get("gw"))) {
            super.onMessageReceived(message);
            return;
        }
        try {
            GiaWidget.pushed(getApplicationContext());
        } catch (Throwable ignored) {
        }
    }
}
