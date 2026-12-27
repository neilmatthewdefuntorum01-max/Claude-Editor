# Siyam

An automation video editor for Android. Nine cursors ("siyam" is Tagalog for nine) edit your video at the same time, entirely on the phone. No uploads, no account, no watermark.

**Install:** open [Actions](../../actions/workflows/android.yml), pick the latest run with a ✓, and download **Siyam-apk**. Unzip it, open `Siyam.apk`, and allow the install. Needs Android 10 or newer and an up-to-date Android System WebView.

## What it does

| | |
|---|---|
| **Auto Edit** | Nine cursors: Cut (silence), Caption, Highlight, Zoom, Frame (shape), Transition, Color, Music, Volume (voice) |
| **Script** | Text + pictures or videos (+ a voice recording if you have one) = a video with scenes and captions |
| **Batch** | One template applied to many videos, saved straight to the gallery |
| **By hand** | Split, delete, trim, move, undo, correct captions |

The caption AI (Whisper) downloads once (40 to 248 MB) and works offline after that. It listens for Tagalog / Taglish or English.

## For developers

```sh
npm install
npm run dev        # in a browser
npm test           # logic
npm run e2e        # the whole app in Chromium (needs ffmpeg and playwright; CAPTIONS=1 includes Whisper)
npm run build && npx cap sync android && (cd android && ./gradlew assembleRelease)
```

- `src/auto.ts`: every editing decision, as pure functions
- `src/cursors.ts`: the nine cursors and what each one waits for
- `src/render.ts`, `src/mix.ts`: picture and sound, shared by preview and export
- `src/main.ts`: the screens
- `android/.../GalleryPlugin.java`: saves to the gallery

`sideload.keystore` is public on purpose, so new builds install over old ones. Use your own private key before publishing to the Play Store.

Inspired by [Concat](https://github.com/jub0t/Concat); none of its code is used here.
