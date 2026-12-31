package app.aioffice;

import android.Manifest;
import android.app.Activity;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.ContentUris;
import android.content.ContentValues;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.graphics.Bitmap;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.os.SystemClock;
import android.provider.MediaStore;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.util.Base64;
import android.util.Size;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONObject;

/** Shows the bundled web app and gives it what a WebView lacks: speech, a voice, saving and sharing. */
public class MainActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net"; // reserved by Google for in-app pages
    private static final int MIC = 1, FILES = 2, GALLERY = 3;

    private WebView web;
    private SpeechRecognizer ears;
    private int session;
    private TextToSpeech voice;
    private boolean voiceReady, voiceChecked;
    private String[] waitingWords;
    private Runnable afterMic;
    private Runnable noMic;
    private ValueCallback<Uri[]> picker;
    private Uri saving;
    private OutputStream out;
    private long lastCrash;

    /** The whole screen for the office; a swipe from the edge still shows Android's own bars. */
    private void fill() {
        getWindow().getDecorView().setSystemUiVisibility(android.view.View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
            | android.view.View.SYSTEM_UI_FLAG_FULLSCREEN | android.view.View.SYSTEM_UI_FLAG_HIDE_NAVIGATION);
    }
    @Override public void onWindowFocusChanged(boolean focus) { super.onWindowFocusChanged(focus); if (focus) fill(); }

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        voice = new TextToSpeech(this, (status) -> runOnUiThread(() -> {
            voiceReady = status == TextToSpeech.SUCCESS;
            voiceChecked = true;
            String[] w = waitingWords;
            waitingWords = null;
            if (w != null) say(w[0], w[1], w[2], w[3]);
        }));
        voice.setOnUtteranceProgressListener(new UtteranceProgressListener() {
            @Override public void onStart(String id) { }
            @Override public void onRangeStart(String id, int start, int end, int frame) { emit("word", id, start); } // subtitles follow the words
            @Override public void onDone(String id) { emit("said", id); }
            @Override public void onStop(String id, boolean interrupted) { emit("said", id); }
            @Override public void onError(String id) { emit("said", id); }
        });
        open();
    }

    private void open() {
        web = new WebView(this);
        web.setBackgroundColor(getColor(R.color.ink));
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setTextZoom(100);
        web.addJavascriptInterface(new Bridge(), "AndroidOffice");
        web.setWebViewClient(new Pages());
        web.setWebChromeClient(new Chrome());
        setContentView(web);
        web.requestFocus(); // recording waits for a focused page
        web.loadUrl("https://" + HOST + "/index.html" + signIn(getIntent()));
        setIntent(new Intent());
    }

    /** What the browser brought back from a sign-in, as "#signin?...", or "". */
    private static String signIn(Intent i) {
        Uri u = i == null ? null : i.getData();
        return u != null && "aioffice".equals(u.getScheme()) && u.getEncodedQuery() != null ? "#signin?" + u.getEncodedQuery() : "";
    }

    @Override protected void onNewIntent(Intent i) {
        super.onNewIntent(i);
        String back = signIn(i);
        if (!back.isEmpty() && web != null) web.evaluateJavascript("location.hash=" + JSONObject.quote(back), null);
    }

    /** Sends an event to js/native.js. */
    private void emit(String name, Object... args) {
        String js = "window.officeEvent(" + JSONObject.quote(name) + "," + new JSONArray(java.util.Arrays.asList(args)) + ")";
        runOnUiThread(() -> { if (web != null) web.evaluateJavascript(js, null); });
    }

    // ---------- Pages ----------
    private class Pages extends WebViewClient {
        @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
            Uri u = r.getUrl();
            if (HOST.equals(u.getHost())) return false;
            if ("https".equals(u.getScheme())) {
                try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (Exception e) { toast("No browser found."); }
            }
            return true; // other sites never open inside the app
        }

        @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
            Uri u = r.getUrl();
            if (!HOST.equals(u.getHost())) return null;
            String path = u.getPath() == null ? "/" : u.getPath();
            if (path.startsWith("/api/")) return server(r, u.getEncodedQuery() == null ? path : path + "?" + u.getEncodedQuery());
            if (path.startsWith("/gallery/")) return gallery(path);
            String file = path.equals("/") ? "index.html" : path.substring(1);
            try {
                return reply(200, type(file), getAssets().open(file));
            } catch (IOException e) {
                return reply(404, "text/plain", new ByteArrayInputStream(new byte[0]));
            }
        }

        @Override public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) {
            ((ViewGroup) v.getParent()).removeView(v);
            v.destroy();
            web = null;
            long now = SystemClock.elapsedRealtime();
            boolean again = lastCrash > 0 && now - lastCrash < 60000;
            lastCrash = now;
            if (again) { // don't loop
                toast("Android System WebView keeps stopping. Update it in the Play Store, then open AI Office again.");
                finish();
            } else {
                open(); // the project is saved, so it comes back
                toast("The app ran out of memory and reopened.");
            }
            return true;
        }
    }

    private static WebResourceResponse reply(int status, String type, InputStream body) {
        String charset = type.startsWith("text/") || type.contains("json") ? "utf-8" : null;
        return new WebResourceResponse(type, charset, status, status < 400 ? "OK" : "Error", Collections.singletonMap("Cache-Control", "no-store"), body);
    }

    private static String type(String file) {
        switch (file.substring(file.lastIndexOf('.') + 1)) {
            case "html": return "text/html";
            case "js": case "mjs": return "text/javascript";
            case "css": return "text/css";
            case "wasm": return "application/wasm";
            case "svg": return "image/svg+xml";
            case "png": return "image/png";
            case "webmanifest": case "json": return "application/json";
            default: return "application/octet-stream";
        }
    }

    /** The publishing desk talks to the owner's own server. WebView hides request bodies, so the page hands them over first (bodyStart). */
    private WebResourceResponse server(WebResourceRequest r, String path) {
        String base = Site.URL;
        if (base.isEmpty()) return reply(404, "text/plain", new ByteArrayInputStream(new byte[0]));
        try {
            HttpURLConnection c = (HttpURLConnection) new URL(base + path).openConnection();
            c.setRequestMethod(r.getMethod());
            c.setInstanceFollowRedirects(false); // the key goes to this server only
            c.setConnectTimeout(15000);
            c.setReadTimeout(180000); // Instagram takes a minute or two
            for (Map.Entry<String, String> h : r.getRequestHeaders().entrySet()) {
                if (h.getKey().equalsIgnoreCase("x-office-key")) c.setRequestProperty("x-office-key", h.getValue());
            }
            String type0 = header(r, "content-type");
            if (header(r, "x-body") != null && type0 != null) {
                File f = bodyFile();
                c.setDoOutput(true);
                c.setRequestProperty("Content-Type", type0);
                c.setFixedLengthStreamingMode(f.length());
                try (InputStream in = new FileInputStream(f); OutputStream o = c.getOutputStream()) {
                    byte[] b = new byte[65536];
                    for (int n; (n = in.read(b)) > 0; ) o.write(b, 0, n);
                } finally { f.delete(); }
            }
            int status = c.getResponseCode();
            if (status >= 300 && status < 400) return reply(404, "text/plain", new ByteArrayInputStream(new byte[0]));
            InputStream body = status < 400 ? c.getInputStream() : c.getErrorStream();
            String type = c.getContentType() == null ? "text/plain" : c.getContentType().split(";")[0].trim();
            return reply(status, type, body == null ? new ByteArrayInputStream(new byte[0]) : body);
        } catch (Exception e) {
            return reply(502, "application/json", new ByteArrayInputStream("{\"error\":\"Couldn't reach the server. Check your internet.\"}".getBytes()));
        }
    }

    private File bodyFile() { return new File(getCacheDir(), "request-body"); }

    private static String header(WebResourceRequest r, String name) {
        for (Map.Entry<String, String> h : r.getRequestHeaders().entrySet()) if (h.getKey().equalsIgnoreCase(name)) return h.getValue();
        return null;
    }

    // ---------- Microphone and files ----------
    private class Chrome extends WebChromeClient {
        @Override public void onPermissionRequest(PermissionRequest r) {
            boolean ours = HOST.equals(r.getOrigin().getHost()) && r.getResources().length == 1
                && PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(r.getResources()[0]);
            if (!ours) { r.deny(); return; }
            withMic(() -> r.grant(r.getResources()), r::deny);
        }

        @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
            if (picker != null) picker.onReceiveValue(null);
            picker = cb;
            Intent i = new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*")
                .putExtra(Intent.EXTRA_ALLOW_MULTIPLE, p.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE);
            // No types means any file: Android has no common type for GLB models.
            String[] types = java.util.Arrays.stream(p.getAcceptTypes()).filter(t -> t.contains("/")).toArray(String[]::new);
            if (types.length > 0) i.putExtra(Intent.EXTRA_MIME_TYPES, types);
            try { startActivityForResult(i, FILES); } catch (Exception e) { picker = null; toast("No file app found."); return false; }
            return true;
        }
    }

    private void withMic(Runnable yes, Runnable no) {
        if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) { yes.run(); return; }
        if (noMic != null) noMic.run();
        afterMic = yes;
        noMic = no;
        requestPermissions(new String[] {Manifest.permission.RECORD_AUDIO}, MIC);
    }

    @Override public void onRequestPermissionsResult(int code, String[] names, int[] results) {
        if (code == GALLERY) { gallery(); return; }
        if (code != MIC) return;
        Runnable next = results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED ? afterMic : noMic;
        afterMic = noMic = null;
        if (next != null) next.run();
    }

    // ---------- Gallery ----------
    private boolean allowed(String permission) { return checkSelfPermission(permission) == PackageManager.PERMISSION_GRANTED; }

    /** "all", "some" (Android 14+: only the videos the person picked) or "no". */
    private String galleryAccess() {
        if (allowed(Build.VERSION.SDK_INT >= 33 ? Manifest.permission.READ_MEDIA_VIDEO : Manifest.permission.READ_EXTERNAL_STORAGE)) return "all";
        return Build.VERSION.SDK_INT >= 34 && allowed(Manifest.permission.READ_MEDIA_VISUAL_USER_SELECTED) ? "some" : "no";
    }

    /** Sends the newest videos to the page: [id, name, seconds, bytes]. */
    private void gallery() {
        String access = galleryAccess();
        if (access.equals("no")) { emit("gallery", access, new JSONArray()); return; }
        new Thread(() -> {
            JSONArray list = new JSONArray();
            String[] want = {MediaStore.Video.Media._ID, MediaStore.Video.Media.DISPLAY_NAME, MediaStore.Video.Media.DURATION, MediaStore.Video.Media.SIZE};
            try (Cursor c = getContentResolver().query(MediaStore.Video.Media.EXTERNAL_CONTENT_URI, want, null, null, MediaStore.Video.Media.DATE_ADDED + " DESC")) {
                while (c != null && c.moveToNext() && list.length() < 300) {
                    String name = c.getString(1);
                    list.put(new JSONArray().put(c.getLong(0)).put(name == null ? "Video" : name).put(c.getLong(2) / 1000).put(c.getLong(3)));
                }
            } catch (Exception e) { emit("gallery", "error", new JSONArray()); return; }
            emit("gallery", access, list);
        }).start();
    }

    /** /gallery/thumb/ID and /gallery/video/ID, for our own page only. */
    private WebResourceResponse gallery(String path) {
        try {
            String[] p = path.split("/");
            Uri u = ContentUris.withAppendedId(MediaStore.Video.Media.EXTERNAL_CONTENT_URI, Long.parseLong(p[3]));
            if (p[2].equals("video")) return reply(200, getContentResolver().getType(u), getContentResolver().openInputStream(u));
            ByteArrayOutputStream o = new ByteArrayOutputStream();
            getContentResolver().loadThumbnail(u, new Size(320, 320), null).compress(Bitmap.CompressFormat.JPEG, 80, o);
            return reply(200, "image/jpeg", new ByteArrayInputStream(o.toByteArray()));
        } catch (Exception e) {
            return reply(404, "text/plain", new ByteArrayInputStream(new byte[0])); // deleted, or no longer allowed
        }
    }

    @Override protected void onActivityResult(int code, int result, Intent data) {
        if (code != FILES || picker == null) return;
        List<Uri> got = new ArrayList<>();
        if (result == RESULT_OK && data != null) {
            ClipData many = data.getClipData();
            if (many != null) for (int i = 0; i < many.getItemCount(); i++) got.add(many.getItemAt(i).getUri());
            else if (data.getData() != null) got.add(data.getData());
        }
        picker.onReceiveValue(got.isEmpty() ? null : got.toArray(new Uri[0]));
        picker = null;
    }

    // ---------- Listening ----------
    private void hear(String lang, int id) {
        if (!SpeechRecognizer.isRecognitionAvailable(this)) { emit("hearError", id, "no-recognizer"); return; }
        if (ears != null) ears.destroy();
        session = id;
        ears = SpeechRecognizer.createSpeechRecognizer(this);
        ears.setRecognitionListener(new RecognitionListener() {
            private void words(Bundle b, boolean last) {
                List<String> w = b.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
                if (session == id) emit("heard", id, w == null || w.isEmpty() ? "" : w.get(0), last);
            }
            @Override public void onResults(Bundle b) { words(b, true); }
            @Override public void onPartialResults(Bundle b) { words(b, false); }
            @Override public void onError(int e) { if (session == id) emit("hearError", id, reason(e)); }
            @Override public void onReadyForSpeech(Bundle b) { }
            @Override public void onBeginningOfSpeech() { }
            @Override public void onRmsChanged(float db) { }
            @Override public void onBufferReceived(byte[] b) { }
            @Override public void onEndOfSpeech() { }
            @Override public void onEvent(int t, Bundle b) { }
        });
        ears.startListening(new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE, lang)
            .putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true));
    }

    private static String reason(int e) {
        switch (e) {
            case SpeechRecognizer.ERROR_NO_MATCH: case SpeechRecognizer.ERROR_SPEECH_TIMEOUT: return "no-speech";
            case SpeechRecognizer.ERROR_NETWORK: case SpeechRecognizer.ERROR_NETWORK_TIMEOUT: case SpeechRecognizer.ERROR_SERVER: return "network";
            case SpeechRecognizer.ERROR_AUDIO: return "audio-capture";
            case SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS: return "recognizer-permission";
            case SpeechRecognizer.ERROR_LANGUAGE_NOT_SUPPORTED: case SpeechRecognizer.ERROR_LANGUAGE_UNAVAILABLE: return "language-not-supported";
            default: return "code " + e;
        }
    }

    // ---------- Speaking ----------
    private void say(String text, String lang, String id, String rate) {
        if (!voiceReady) { emit("said", id); return; }
        voice.setLanguage(Locale.forLanguageTag(lang));
        voice.setSpeechRate(Float.parseFloat(rate));
        if (voice.speak(text, TextToSpeech.QUEUE_FLUSH, null, id) != TextToSpeech.SUCCESS) emit("said", id);
    }

    // ---------- Called from js/native.js ----------
    private class Bridge {
        @JavascriptInterface public void listen(String lang, int id) {
            runOnUiThread(() -> withMic(() -> hear(lang, id), () -> emit("hearError", id, "not-allowed")));
        }
        @JavascriptInterface public void askMic() {
            runOnUiThread(() -> withMic(() -> emit("mic", true), () -> emit("mic", false)));
        }
        /** ask: show Android's question first. On Android 14 and later it also changes which videos are shared. */
        @JavascriptInterface public void gallery(boolean ask) {
            runOnUiThread(() -> {
                if (!ask || galleryAccess().equals("all")) { MainActivity.this.gallery(); return; }
                requestPermissions(Build.VERSION.SDK_INT >= 34 ? new String[] {Manifest.permission.READ_MEDIA_VIDEO, Manifest.permission.READ_MEDIA_VISUAL_USER_SELECTED}
                    : new String[] {Build.VERSION.SDK_INT == 33 ? Manifest.permission.READ_MEDIA_VIDEO : Manifest.permission.READ_EXTERNAL_STORAGE}, GALLERY);
            });
        }
        @JavascriptInterface public void stopListening(boolean cancel) {
            runOnUiThread(() -> {
                if (ears == null) return;
                if (cancel) { session = -1; ears.cancel(); } else ears.stopListening();
            });
        }
        @JavascriptInterface public void speak(String text, String lang, String id, String rate) {
            runOnUiThread(() -> { if (voiceChecked) say(text, lang, id, rate); else waitingWords = new String[] {text, lang, id, rate}; });
        }
        @JavascriptInterface public String site() { return Site.URL; }
        @JavascriptInterface public void hush() { runOnUiThread(() -> { waitingWords = null; voice.stop(); }); }
        @JavascriptInterface public void copy(String text) {
            runOnUiThread(() -> getSystemService(ClipboardManager.class).setPrimaryClip(ClipData.newPlainText("AI Office", text)));
        }
        @JavascriptInterface public void awake(boolean on) {
            runOnUiThread(() -> {
                if (on) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            });
        }

        // The video arrives in pieces and goes straight to the gallery. Each returns "" or an error.
        @JavascriptInterface public String bodyStart() {
            File f = bodyFile();
            return !f.exists() || f.delete() ? "" : "Couldn't prepare the video.";
        }
        @JavascriptInterface public String bodyPart(String base64) {
            try (OutputStream o = new FileOutputStream(bodyFile(), true)) { o.write(Base64.decode(base64, Base64.DEFAULT)); return ""; }
            catch (Exception e) { return "Couldn't prepare the video. The phone may be out of space."; }
        }
        @JavascriptInterface public String saveStart(String name, String type) {
            saveCancel();
            boolean film = type.startsWith("video/"); // the video gallery refuses every other kind of file
            ContentValues v = new ContentValues();
            v.put(MediaStore.MediaColumns.DISPLAY_NAME, name);
            v.put(MediaStore.MediaColumns.MIME_TYPE, type);
            v.put(MediaStore.MediaColumns.RELATIVE_PATH, (film ? Environment.DIRECTORY_MOVIES : Environment.DIRECTORY_DOWNLOADS) + "/AI Office");
            v.put(MediaStore.MediaColumns.IS_PENDING, 1);
            try {
                saving = getContentResolver().insert(film ? MediaStore.Video.Media.EXTERNAL_CONTENT_URI : MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
                out = getContentResolver().openOutputStream(saving);
                return "";
            } catch (Exception e) { saveCancel(); return "Couldn't save the file."; }
        }
        @JavascriptInterface public String savePart(String base64) {
            try { out.write(Base64.decode(base64, Base64.DEFAULT)); return ""; }
            catch (Exception e) { saveCancel(); return "Couldn't save. The phone may be out of space."; }
        }
        @JavascriptInterface public String saveEnd(String type) {
            try {
                out.close();
                out = null;
                ContentValues v = new ContentValues();
                v.put(MediaStore.MediaColumns.IS_PENDING, 0);
                getContentResolver().update(saving, v, null, null);
            } catch (Exception e) { saveCancel(); return "Couldn't save. The phone may be out of space."; }
            Uri done = saving;
            saving = null;
            runOnUiThread(() -> {
                toast(type.startsWith("video/") ? "Saved in your gallery, in the AI Office folder." : "Saved in Downloads, in the AI Office folder.");
                Intent i = new Intent(Intent.ACTION_SEND).setType(type).putExtra(Intent.EXTRA_STREAM, done).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                i.setClipData(ClipData.newRawUri("", done));
                startActivity(Intent.createChooser(i, null));
            });
            return "";
        }
        private void saveCancel() {
            try { if (out != null) out.close(); } catch (IOException e) { /* already broken */ }
            if (saving != null) getContentResolver().delete(saving, null, null);
            out = null;
            saving = null;
        }
    }

    private void toast(String text) { Toast.makeText(this, text, Toast.LENGTH_LONG).show(); }

    @Override public void onBackPressed() {
        if (web == null) return;
        web.evaluateJavascript("window.officeBack()", (handled) -> { if (!"true".equals(handled)) moveTaskToBack(true); });
    }

    @Override protected void onPause() { super.onPause(); if (web != null) web.onPause(); }
    @Override protected void onResume() { super.onResume(); if (web != null) web.onResume(); }

    @Override protected void onDestroy() {
        if (ears != null) ears.destroy();
        voice.shutdown();
        if (web != null) web.destroy();
        web = null;
        super.onDestroy();
    }
}
