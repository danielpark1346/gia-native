package com.giafamily.gia;

import android.os.Bundle;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(GiaWidgetPlugin.class);   // 홈 화면 위젯과 잇는 부품 (super.onCreate 전에 등록해야 함)
        super.onCreate(savedInstanceState);
    }
}
