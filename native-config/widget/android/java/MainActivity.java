package com.giafamily.gia;

import android.os.Bundle;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(GiaWidgetPlugin.class);   // 홈 화면 위젯과 잇는 부품 (super.onCreate 전에 등록해야 함)
        registerPlugin(GiaFilePlugin.class);     // 앨범 PDF를 바로 저장하고 여는 부품
        registerPlugin(GiaRadioPlugin.class);    // 앱을 꺼도 나오는 라디오
        registerPlugin(GiaSharePlugin.class);    // 다른 앱에서 '공유 → Gia' 로 온 사진·영상 받기
        super.onCreate(savedInstanceState);
    }
}
