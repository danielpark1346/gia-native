package com.giafamily.gia;

import android.app.job.JobParameters;
import android.app.job.JobService;
import android.content.Context;
import android.net.Network;
import android.os.Build;

/** 위젯이 서버와 주고받는 작업: 누른 것 보내기 / 새로 받기. 휴대폰이 인터넷을 쓰게 해 주는 동안만 돎 */
public class GiaWidgetJob extends JobService {

    @Override
    public boolean onStartJob(final JobParameters params) {
        final Context c = getApplicationContext();
        final Network net = Build.VERSION.SDK_INT >= 28 ? params.getNetwork() : null;
        new Thread(() -> {
            try {
                if (GiaWidget.isFetch(params.getJobId())) GiaWidget.fetch(c, net);
                else if (!GiaWidget.drain(c, net) && !GiaWidget.drain(c, null)) GiaWidget.fail(c);   // 받은 연결이 안 되면 기본 연결로 한 번 더
            } catch (Throwable ignored) {
            }
            try {
                GiaWidget.render(c);
            } catch (Throwable ignored) {
            }
            jobFinished(params, false);
        }, "gia-widget-job").start();
        return true;
    }

    @Override
    public boolean onStopJob(JobParameters params) {
        return !GiaWidget.isFetch(params.getJobId());   // 보내던 중에 멈췄으면 다시(같은 번호라 두 번 기록되지 않음)
    }
}
