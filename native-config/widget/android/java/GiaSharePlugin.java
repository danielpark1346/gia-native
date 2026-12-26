package com.giafamily.gia;

import android.content.Intent;
import android.content.ContentResolver;
import android.net.Uri;
import android.webkit.MimeTypeMap;

import com.getcapacitor.JSObject;
import com.getcapacitor.JSArray;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.File;
import java.io.InputStream;
import java.io.OutputStream;
import java.io.FileOutputStream;
import java.util.ArrayList;
import java.util.List;

/**
 * 다른 앱에서 "공유 → Gia" 로 보낸 사진·영상을 받는 부품.
 * 공유 인텐트의 파일을 앱 캐시(cache/shared)로 복사하고, 웹에 알림.
 *   - 앱이 공유로 처음 켜지면: load()에서 처리 → pending 보관, 웹이 consume()으로 가져감
 *   - 앱이 켜져 있는데 공유가 오면: handleOnNewIntent → 'shared' 이벤트로 바로 알림
 */
@CapacitorPlugin(name = "GiaShare")
public class GiaSharePlugin extends Plugin {
    private JSObject pending = null;

    @Override
    public void load() {
        Intent i = getActivity() != null ? getActivity().getIntent() : null;
        JSObject r = handle(i);
        if (r != null) pending = r;
    }

    @Override
    protected void handleOnNewIntent(Intent intent) {
        super.handleOnNewIntent(intent);
        JSObject r = handle(intent);
        if (r != null) {
            pending = r;
            notifyListeners("shared", r);
        }
    }

    @PluginMethod
    public void consume(PluginCall call) {
        if (pending != null) { call.resolve(pending); pending = null; }
        else { JSObject e = new JSObject(); e.put("files", new JSArray()); call.resolve(e); }
    }

    private JSObject handle(Intent intent) {
        if (intent == null) return null;
        String action = intent.getAction();
        if (action == null) return null;
        List<Uri> uris = new ArrayList<>();
        if (Intent.ACTION_SEND.equals(action)) {
            Uri u = intent.getParcelableExtra(Intent.EXTRA_STREAM);
            if (u != null) uris.add(u);
        } else if (Intent.ACTION_SEND_MULTIPLE.equals(action)) {
            ArrayList<Uri> us = intent.getParcelableArrayListExtra(Intent.EXTRA_STREAM);
            if (us != null) uris.addAll(us);
        } else {
            return null;
        }
        if (uris.isEmpty()) return null;

        File dir = new File(getContext().getCacheDir(), "shared");
        dir.mkdirs();
        // 오래된 공유 파일 정리
        File[] old = dir.listFiles();
        if (old != null) for (File f : old) { if (System.currentTimeMillis() - f.lastModified() > 3600_000L) f.delete(); }

        ContentResolver cr = getContext().getContentResolver();
        JSArray files = new JSArray();
        int n = 0;
        for (Uri u : uris) {
            if (n >= 100) break;
            try {
                String type = cr.getType(u);
                if (type == null) type = intent.getType();
                if (type == null) type = "";
                if (!(type.startsWith("image/") || type.startsWith("video/"))) continue;
                String ext = MimeTypeMap.getSingleton().getExtensionFromMimeType(type);
                if (ext == null) ext = type.startsWith("video/") ? "mp4" : "jpg";
                String name = queryName(cr, u);
                if (name == null) name = "shared_" + System.currentTimeMillis() + "_" + n + "." + ext;
                File out = new File(dir, System.nanoTime() + "_" + name);
                try (InputStream in = cr.openInputStream(u); OutputStream os = new FileOutputStream(out)) {
                    if (in == null) continue;
                    byte[] buf = new byte[65536];
                    int c;
                    while ((c = in.read(buf)) > 0) os.write(buf, 0, c);
                }
                JSObject f = new JSObject();
                f.put("path", out.getAbsolutePath());
                f.put("name", name);
                f.put("type", type);
                files.put(f);
                n++;
            } catch (Exception e) {
                // 한 파일 실패는 건너뜀
            }
        }
        if (files.length() == 0) return null;
        // 받은 공유는 한 번만 처리하도록 인텐트를 비움
        intent.setAction(Intent.ACTION_MAIN);
        intent.removeExtra(Intent.EXTRA_STREAM);
        JSObject r = new JSObject();
        r.put("files", files);
        return r;
    }

    private String queryName(ContentResolver cr, Uri u) {
        try (android.database.Cursor c = cr.query(u, null, null, null, null)) {
            if (c != null && c.moveToFirst()) {
                int idx = c.getColumnIndex(android.provider.OpenableColumns.DISPLAY_NAME);
                if (idx >= 0) return c.getString(idx);
            }
        } catch (Exception e) {}
        return null;
    }
}
