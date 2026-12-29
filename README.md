# AI Office

Phone app na may limang AI agent. Sabihin mo ang title o topic, at gagawan ka nila ng video.

| Agent | Trabaho |
|---|---|
| **Sachi** | Manager. Nakikinig, sumasagot nang may boses, at nag-uutos sa team |
| **Nofie** | Research Specialist. Facts na may source |
| **Cloud** | Script Writer. Script, captions at haba ng bawat scene |
| **Bruno** | Video Production Director. Kumukuha ng video at larawan, nag-e-edit, at pumipili ng estilo |
| **Oreo** | Marketing & Publishing Specialist. Title, description, hashtags at credits |

## Buksan sa phone

Kailangan ng HTTPS para gumana ang microphone. Libre ito sa GitHub Pages:

1. Sa repo: **Settings → Pages → Deploy from a branch**. Piliin ang branch at ang folder na **/docs**, tapos **Save**.
2. Pagkalipas ng ilang minuto, buksan sa phone: `https://<username>.github.io/<repo>/`
3. Android: Chrome menu → **Add to Home screen**. iPhone: Safari → Share → **Add to Home Screen**.
4. Pindutin ang mic at payagan ang microphone.

## Mga puwedeng sabihin

- “Gawa ka ng video tungkol sa Bulkang Mayon”
- “Hanapan mo ako ng video at larawan ng jeepney”
- “Palitan ang scene 2 ng lumilipad na eroplano”
- “Gawing mas nakakatawa ang script” (kailangan ng Claude API key)
- “Itigil”

## Mga API key (opsyonal, sa Settings ng app)

| Key | Wala | Mayroon |
|---|---|---|
| Claude | Wikipedia at template; simpleng utos lang ang naiintindihan | Totoong usapan, web research, at orihinal na script. Sinisingil sa Anthropic account mo |
| Pexels (libre) | Openverse at Wikimedia Commons | Dagdag na stock video at larawan |

Nakatago ang mga key sa browser ng phone lang. Huwag ilagay sa code o sa repo.

## Mga limitasyon

- **Pinterest, TikTok, Instagram, YouTube, Facebook:** hindi awtomatikong nakukuhanan. Binubuksan ng app ang search nila; ikaw ang magse-save at mag-a-upload ng may karapatan kang gamitin.
- **Boses sa export:** kasama ang boses na ni-record mo at ang music. Pang-preview lang ang boses ng phone, dahil hindi ito pinapa-record ng browser.
- **Export:** kasinghaba ng video ang paghihintay, at dapat nakabukas ang app.
- **Pag-post:** share sheet ng phone ang gamit; ikaw ang huling pipindot.

## Blender at Lemo-Opuscar

Hindi kaya ng phone ang mga ito. Sa **Publish** tab, kopyahin ang utos at i-paste sa Claude Code. Direktang gamit ng Blender renderer (kailangan ng `ffmpeg`):

```sh
pip install bpy
python tools/blender/render.py project.json --out out --still 2   # isang larawan muna
python tools/blender/render.py project.json --out out             # buong video
```

Sa PC na may GPU, idagdag ang `--engine eevee` para mas mabilis.

## Para sa developer

Walang build step ang app: plain HTML, CSS at JS modules sa `docs/`.

```sh
npm start          # http://localhost:8080
npm test           # logic
npm run test:e2e   # buong daloy sa browser (kailangan ng playwright at ffmpeg)
npm run vendor     # i-bundle ulit ang Anthropic SDK
```
