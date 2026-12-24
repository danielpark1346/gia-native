package com.giafamily.gia;

import android.content.ActivityNotFoundException;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.File;
import java.io.FileInputStream;
import java.io.InputStream;
import java.io.OutputStream;

/**
 * 앱이 만든 파일(앨범 PDF)을 공유 창 없이 바로 저장하고 여는 부품. JS에서는 Capacitor.Plugins.GiaFile
 *   save({ uri, name, open }) → { ok, where, opened }
 *   저장되는 곳: 다운로드 → Gia. 권한을 묻지 않음(안드로이드 10부터). 더 옛 안드로이드는 못 함 → 앱이 공유 창으로 대신함
 */
@CapacitorPlugin(name = "GiaFile")
public class GiaFilePlugin extends Plugin {

    @PluginMethod
    public void save(final PluginCall call) {
        if (Build.VERSION.SDK_INT < 29) {
            call.reject("old");
            return;
        }
        final String uri = call.getString("uri", ""), name = call.getString("name", "Gia.pdf"), mime = call.getString("mime", "application/pdf");
        final boolean open = Boolean.TRUE.equals(call.getBoolean("open", true));
        final Context c = getContext().getApplicationContext();
        new Thread(() -> {
            ContentResolver r = c.getContentResolver();
            Uri dest = null;
            try {
                ContentValues v = new ContentValues();
                v.put(MediaStore.MediaColumns.DISPLAY_NAME, name.replaceAll("[\\\\/:*?\"<>|]", " ").trim());   // 같은 이름이 있으면 안드로이드가 뒤에 번호를 붙임
                v.put(MediaStore.MediaColumns.MIME_TYPE, mime);
                v.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/Gia");
                v.put(MediaStore.MediaColumns.IS_PENDING, 1);
                dest = r.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
                if (dest == null) throw new Exception("insert");
                File src = new File(Uri.parse(uri).getPath());
                try (InputStream in = new FileInputStream(src); OutputStream out = r.openOutputStream(dest)) {
                    if (out == null) throw new Exception("open");
                    byte[] b = new byte[65536];
                    int n;
                    while ((n = in.read(b)) > 0) out.write(b, 0, n);
                }
                ContentValues done = new ContentValues();
                done.put(MediaStore.MediaColumns.IS_PENDING, 0);
                r.update(dest, done, null, null);
                src.delete();   // 잠깐 써 둔 파일
            } catch (Exception e) {
                if (dest != null) {
                    try {
                        r.delete(dest, null, null);   // 쓰다 만 것은 남기지 않음
                    } catch (Exception ignored) {
                    }
                }
                call.reject("save: " + e.getMessage());
                return;
            }
            boolean opened = false;
            if (open && getActivity() != null) {
                try {
                    getActivity().startActivity(new Intent(Intent.ACTION_VIEW).setDataAndType(dest, mime).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION));
                    opened = true;
                } catch (ActivityNotFoundException e) {
                    opened = false;   // PDF를 여는 앱이 없음
                }
            }
            JSObject o = new JSObject();
            o.put("ok", true);
            o.put("where", "다운로드의 Gia 폴더");
            o.put("opened", opened);
            call.resolve(o);
        }, "gia-file").start();
    }
}
