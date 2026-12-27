package app.siyam.editor;

import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Intent;
import android.net.Uri;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import android.view.WindowManager;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.IOException;
import java.io.OutputStream;
import java.util.HashMap;
import java.util.Map;

/** Saves a finished video into Movies/Siyam, piece by piece, and shares it. */
@CapacitorPlugin(name = "Gallery")
public class GalleryPlugin extends Plugin {

    // Capacitor runs plugin calls one at a time on a single handler thread.
    private final Map<String, OutputStream> open = new HashMap<>();

    @PluginMethod
    public void begin(PluginCall call) {
        ContentValues v = new ContentValues();
        v.put(MediaStore.Video.Media.DISPLAY_NAME, call.getString("name", "Siyam.mp4"));
        v.put(MediaStore.Video.Media.MIME_TYPE, "video/mp4");
        v.put(MediaStore.Video.Media.RELATIVE_PATH, Environment.DIRECTORY_MOVIES + "/Siyam");
        v.put(MediaStore.Video.Media.IS_PENDING, 1);
        try {
            Uri uri = resolver().insert(MediaStore.Video.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY), v);
            if (uri == null) throw new IOException("no uri");
            open.put(uri.toString(), resolver().openOutputStream(uri));
            call.resolve(new JSObject().put("id", uri.toString()));
        } catch (Exception e) {
            call.reject("Hindi mabuksan ang gallery.", e);
        }
    }

    @PluginMethod
    public void append(PluginCall call) {
        try {
            open.get(call.getString("id")).write(Base64.decode(call.getString("data"), Base64.DEFAULT));
            call.resolve();
        } catch (Exception e) {
            call.reject("Hindi na-save ang video. Baka puno na ang storage.", e);
        }
    }

    @PluginMethod
    public void finish(PluginCall call) {
        String id = call.getString("id");
        try {
            open.remove(id).close();
            ContentValues v = new ContentValues();
            v.put(MediaStore.Video.Media.IS_PENDING, 0);
            resolver().update(Uri.parse(id), v, null, null);
            call.resolve(new JSObject().put("uri", id));
        } catch (Exception e) {
            call.reject("Hindi natapos ang pag-save.", e);
        }
    }

    @PluginMethod
    public void cancel(PluginCall call) {
        String id = call.getString("id");
        try {
            OutputStream out = open.remove(id);
            if (out != null) out.close();
        } catch (IOException ignored) {
            // The half-written file is deleted next.
        }
        resolver().delete(Uri.parse(id), null, null);
        call.resolve();
    }

    @PluginMethod
    public void share(PluginCall call) {
        Uri uri = Uri.parse(call.getString("uri"));
        Intent send = new Intent(Intent.ACTION_SEND)
            .setType("video/mp4")
            .putExtra(Intent.EXTRA_STREAM, uri)
            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        getActivity().startActivity(Intent.createChooser(send, "I-share ang video"));
        call.resolve();
    }

    @PluginMethod
    public void keepAwake(PluginCall call) {
        boolean on = Boolean.TRUE.equals(call.getBoolean("on"));
        getActivity().runOnUiThread(() -> {
            if (on) getActivity().getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            else getActivity().getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        });
        call.resolve();
    }

    private ContentResolver resolver() {
        return getContext().getContentResolver();
    }
}
