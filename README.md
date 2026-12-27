# Siyam

An automation video editor for Android. Nine cursors ("siyam" is Tagalog for nine) edit your video at the same time, entirely on the phone. No uploads, no account, no watermark. A free picture search sends only your search words to Wikimedia. The optional AI video is the one exception: it sends the picture and text you choose to Higgsfield.

**Install:** on your phone, download [Siyam.apk](../../releases/latest/download/Siyam.apk), open it, and allow the install. Needs Android 10 or newer and an up-to-date Android System WebView.

## What it does

| | |
|---|---|
| **Auto Edit** | Nine cursors: Cut (silence), Caption, Highlight, Zoom, Frame (shape), Transition, Color, Music, Volume (voice) |
| **Modes** | Affiliate, Explainer, Storytelling, Montage and Documentary each start with their own pace, shape, captions and music. Montage cuts to the beat |
| **Script** | Text + pictures or videos (+ a voice recording if you have one) = a video with scenes and captions |
| **Batch** | One template applied to many videos, saved straight to the gallery |
| **Free pictures** | Search Wikimedia Commons inside the app. Only CC0 and public domain pictures are shown, so no credit is needed |
| **3D camera moves** | Push in, pull out, orbit, crane, dolly zoom and crash zoom through a still picture. Depth is measured on the phone |
| **AI video** | Turns a picture into moving video through your own paid Higgsfield API account. Shows the price first |
| **Styles** | VHS, Thermal, 1-bit and Comic |
| **By hand** | Split, delete, trim, move, undo, correct captions |

The caption AI (Whisper, 40 to 248 MB) and the depth AI (Depth Anything V2 Small, 27 MB) each download once and work offline after that. It listens for Tagalog / Taglish or English.

## For developers

```sh
npm install
npm run dev        # in a browser
npm test           # logic
npm run e2e        # the whole app in Chromium (needs ffmpeg and playwright; CAPTIONS=1 includes Whisper)
npm run build && npx cap sync android && (cd android && ./gradlew assembleRelease)
```

- `src/auto.ts`: every editing decision, as pure functions
- `src/modes.ts`: what each mode starts with
- `src/cursors.ts`: the nine cursors and what each one waits for
- `src/render.ts`, `src/mix.ts`: picture and sound, shared by preview and export
- `src/style.ts`: the picture styles (one WebGL shader)
- `src/parallax.ts`, `src/depth.ts`: 3D camera moves
- `src/higgsfield.ts`: paid AI video, with the user's own key
- `src/commons.ts`: free picture search
- `src/main.ts`: the screens
- `android/.../GalleryPlugin.java`: saves to the gallery

To release, raise `versionName` in `android/app/build.gradle` and push. The build publishes it once the phone test passes.

`sideload.keystore` is public on purpose, so new builds install over old ones. Use your own private key before publishing to the Play Store.

## Related open source

[higgsfield](https://github.com/higgsfield-ai/higgsfield) (Apache 2.0) is a framework for training very large AI models across many GPU servers. It is not a video generator, and Siyam does not use it. The AI videos in Siyam come from the separate, paid [Higgsfield API](https://docs.higgsfield.ai).

## Credits

Inspired by [Concat](https://github.com/jub0t/Concat); none of its code is used here.

The styles are adapted from [Lemo-Opuscar](https://github.com/lemomo-ai/lemo-opuscar) by Lemomo (LemoLab), MIT ([license](public/lemo-opuscar-license.txt)).
