# AI Office

A phone app with five AI agents in a living office. Say a title or topic and they make you a video. When they have no task, they get coffee or play pickleball.

| Agent | Job |
|---|---|
| **Sachi** | Manager. Listens, talks back and directs the team |
| **Nofie** | Research Specialist. Facts with sources |
| **Cloud** | Script Writer. Script, captions and scene lengths |
| **Bruno** | Video Production Director. Finds videos and images, edits, picks a style |
| **Oreo** | Marketing & Publishing Specialist. Titles, description, hashtags and credits |

## Open it on your phone

The microphone needs HTTPS. Pick one:

**A. Cloudflare (free, needed for the Connect tab)**

1. Create a project and API key at [dashboard.composio.dev](https://dashboard.composio.dev).
2. In the [Cloudflare dashboard](https://dash.cloudflare.com): **Workers & Pages → Create application → GitHub**, choose this repo, keep the name `ai-office`, then **Save and Deploy**. If the app is on a branch other than the default, set it as the production branch in the Worker's **Settings → Build**.
3. In that Worker: **Settings → Variables and Secrets**. Add two values of type **Secret**, then deploy:
   - `COMPOSIO_API_KEY`: the key from step 1
   - `OFFICE_PASSWORD`: a password you make up, 12 characters or more
4. Open the `workers.dev` link on your phone. In the **Connect** tab, enter the office password and tap **Connect**.

**B. GitHub Pages (everything except Connect)**

**Settings → Pages → Deploy from a branch**, choose the branch and the **/docs** folder.

Then use **Add to Home Screen** in Chrome (Android) or Safari (iPhone).

**C. Android app (APK)**

Download: [`download/AI-Office.apk`](download/AI-Office.apk). `android/` wraps the same app for Android 10 and later. It uses the phone's own speech recognition and voice, and saves videos to the gallery (**Movies/AI Office**). For the Connect tab, do setup A first, then enter your `workers.dev` address in the tab.

To build it you need a JDK (17+) and the Android SDK (`platforms;android-35`, `build-tools;35.0.0`):

```sh
export ANDROID_HOME=/path/to/sdk OFFICE_KEYSTORE=/path/to/ai-office.jks OFFICE_KEYSTORE_PASSWORD=...
android/build.sh      # writes android/build/AI-Office.apk
```

Raise `VERSION_CODE` in `build.sh` for each update and always sign with the same key. Keep the key out of this repo: anyone holding it can sign fake updates.

## Things to say

- “Make a video about Mayon Volcano”
- “Find videos and images of a jeepney”
- “Change scene 2 to a plane taking off”
- “Edit the script: make it funnier” (needs an AI key)
- “Stop”

Tagalog commands work too. Choose Filipino under **Settings → Listening language**.

## API keys (optional, in the app's Settings)

| Brain | Cost | Notes |
|---|---|---|
| None | Free | Wikipedia facts, a template script and simple commands |
| Google Gemini, Groq, OpenRouter | Free tier | Real conversation and scripts. Facts come from Wikipedia. Chosen from [awesome-free-llm-apis](https://github.com/mnfst/awesome-free-llm-apis) |
| Claude | Paid | Adds web research with sources |

A free [Pexels](https://www.pexels.com/api/) key adds more stock media. **Test key** checks a key without spending tokens. These keys stay in your phone's browser; never put them in this repo.

## Connected accounts

[Composio](https://github.com/ComposioHQ/composio) handles the logins. Its key stays on the Worker (`server/worker.js`), because Composio says never to put it in a phone or browser.

- **Facebook:** Pages only, not personal profiles.
- **Instagram:** Business or Creator accounts only.
- The tab connects, checks and disconnects accounts. Posting still goes through the phone's share sheet.

## API logs in Grafana

Needs Docker on a computer:

```sh
cd tools/grafana
echo "GRAFANA_PASSWORD=$(openssl rand -hex 16)" > .env
docker compose up -d
```

Open the app at `http://localhost:8080`, turn on **Settings → Send API logs to my Grafana**, then see `http://localhost:3000/d/ai-office` (user `admin`, password in `.env`). Logs hold the service, status, speed, model and tokens; never keys, topics or scripts. Without Grafana, the last 200 calls are kept on the phone and Settings shows the latest 50.

## Limits

- **Finding media on Pinterest, TikTok, Instagram, YouTube, Facebook:** the app opens their search; you save and upload what you have the right to use.
- **Voice in exports:** your own recording and music are included. The phone's voice is preview only, because browsers can't record it.
- **Export** takes as long as the video, with the app open.

## Blender and Lemo-Opuscar

These don't run on a phone. Copy a prompt from the **Publish** tab into Claude Code. To use the Blender renderer directly (needs `ffmpeg`):

```sh
pip install bpy
python tools/blender/render.py project.json --out out --still 2   # one image first
python tools/blender/render.py project.json --out out             # full video
```

Add `--engine eevee` on a computer with a GPU.

## For developers

The app in `docs/` has no build step: plain HTML, CSS and JS modules.

```sh
npm install
npm start          # app only, http://localhost:8080
npm run server     # app + Connect API; put the two secrets in .dev.vars
npm test           # logic and server
npm run test:e2e   # full flow in a browser (needs playwright and ffmpeg)
npm run test:native # the parts only the Android app uses
npm run vendor     # rebundle the Anthropic SDK
```
