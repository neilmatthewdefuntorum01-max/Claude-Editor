# Siyam

Automation video editor para sa Android. Siyam na cursor ang sabay-sabay na nag-e-edit ng video mo, lahat sa loob ng phone. Walang upload, walang account, walang watermark.

**I-install:** buksan ang [Actions](../../actions/workflows/android.yml), piliin ang pinakabagong run na may ✓, at i-download ang **Siyam-apk**. I-unzip, buksan ang `Siyam.apk`, at payagan ang pag-install. Kailangan ang Android 10 pataas at updated na Android System WebView.

## Mga kaya nito

| | |
|---|---|
| **Auto Edit** | Siyam na cursor: Putol (tahimik), Caption, Diin (highlight), Zoom, Kwadro (hugis), Lipat (transition), Kulay, Musika, Lakas (boses) |
| **Script** | Teksto + larawan o video (+ boses kung meron) = video na may eksena at caption |
| **Batch** | Isang template sa maraming video, diretso sa gallery |
| **Manual** | Hatiin, burahin, putulin, ilipat, i-undo, itama ang caption |

Ang caption AI (Whisper) ay isang beses dina-download (40 hanggang 248 MB) at gumagana offline pagkatapos.

## Para sa developer

```sh
npm install
npm run dev        # sa browser
npm test           # logic
npm run e2e        # buong app sa Chromium (kailangan ng ffmpeg at playwright; CAPTIONS=1 para isama ang Whisper)
npm run build && npx cap sync android && (cd android && ./gradlew assembleRelease)
```

- `src/auto.ts`: lahat ng desisyon sa pag-edit, purong functions
- `src/cursors.ts`: ang siyam na cursor at kung ano ang hinihintay ng bawat isa
- `src/render.ts`, `src/mix.ts`: larawan at tunog, iisa para sa preview at export
- `src/main.ts`: mga screen
- `android/.../GalleryPlugin.java`: pag-save sa gallery

Ang `sideload.keystore` ay sadyang pampubliko para ma-update ang app nang hindi ina-uninstall. Gumamit ng sariling pribadong key bago ilagay sa Play Store.

Inspirasyon ang [Concat](https://github.com/jub0t/Concat); walang code nito ang ginamit dito.
