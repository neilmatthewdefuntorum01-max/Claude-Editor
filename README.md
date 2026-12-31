# AI Office

A phone app with ten AI agents (twelve in Affiliate Mode) in a living office. Say a title or topic and they make you a video. When they have no task, they get coffee at one of three stations, play pickleball, water the garden, or head to the game zone: a PlayStation lounge, an arcade, and a track for remote control cars, each as big as the pickleball court. The east side has five more places: a meeting room, a cafeteria, a rooftop garden with a city view, a cinema and a gym. It is always night there: a lamp on every desk, street lights along every path. The office is a floating 3D island: drag to turn it 360°, pinch to zoom, tap a robot or its room to talk to it, or use the chat button to show or hide the chat.

| Agent | Job |
|---|---|
| **Sachi** | Bot Manager. Listens, directs the team, checks the script and shows everything that waits for you |
| **Nofie** | Research Specialist. Facts with sources |
| **Cloudy** | Scriptwriter. Script, captions and scene lengths |
| **Bitong** | Audio Sound Engineer. Music, sound effects and the ElevenLabs voices: a different one for every character |
| **Bruno** | Video Production Director. Storyboards and animates 2D shorts with Three.js, with Blender-made models and Lemo-Opuscar styles, and finds pictures and clips |
| **Oreo** | Creative Designer. Three thumbnails to choose from |
| **Casper** | Video Editor. Effects, transitions, pacing, subtitles and the export |
| **Cooper** | Fact Checker. Checks every line of the finished video against the research |
| **Tofu** | SEO & Publishing Specialist. Title, caption, hashtags, posting time and the posts themselves |
| **Fluppy** | Analytics Specialist. A report on each video, from real numbers only |
| **Mijo** | TikTok Shop product. In Affiliate Mode only |
| **Bob** | Shopee link on Facebook. In Affiliate Mode only |

Tap **Team chart** to see who does what and who is working. Each card shows what that bot really has now: its question, the thumbnail, hashtags, scenes and voices, and the logos of your connected accounts. The work goes Nofie → Cooper → Cloudy → Bruno → Oreo → Bitong → Casper → Tofu → Fluppy, and Sachi watches every step.

- **Sound** (`docs/js/sound.js`): six music tracks and the sound effects are made on the phone from plain maths, so there is no download, no credit and no licence. Say “change the music to calm” or “no sound effects”, or pick them in the Video tab. Your own music file replaces the track.
- **Edit** (`docs/js/cuts.js`): each scene has an effect, and photos and clips also have a transition. Say “make it faster” to Casper, or change one scene in the Video tab. **Save subtitles** gives an .srt file.
- **Subtitles that follow the voice** (`docs/js/timing.js`): the recording itself is measured on your phone, for free, so each phrase appears when it is said and waits in the pauses. The same timing is used on screen, in the exported video and in the .srt. Silence before and after a voice is cut, and all voices get the same loudness.
- **Facts:** Cooper stops and asks when the research doesn't confirm a line. With a connected brain Cooper can correct it.
- **Report** (`docs/js/report.js`): length, pace, opening line, facts, quality and work time, compared with your other videos on that phone. Views and likes are not connected, so they are never shown.

Tap **POV** to walk around the office yourself. You are an eleventh robot, white with a top hat, that only you control: use the round pad (or W A S D) to walk and drag to look around. Walls and furniture stop you, and you can climb to the rooftop. Stand beside a bot and tap **Talk to** to open its panel. **See my bot** shows you from behind. The app never gives this robot any work. Walkable ground is read from the 3D model itself (`office3d/walk.js`).

**Affiliate Mode.** A switch at the top of the Team chart. On: Mijo and Bob join, and new videos get motion graphics (`docs/js/motion.js`). Send Sachi your own video (up to 3 minutes) and the title, product card, good points and end card are added on top; its own sound stays. Oreo picks the sharpest, brightest frame as the thumbnail. With OpenRouter connected, Bitong sends the sound (16 kHz, never the picture) to a free OpenRouter speech-to-text model, which may keep what it receives. The words go into the caption and hashtags, and you can correct them in the Publish tab, or listen again with Whisper for under $0.01 of OpenRouter credits. If there is no speech, or OpenRouter isn't connected (or in the claude.ai edition), Tofu asks what the video is about. Tofu then asks TikTok or Shopee, and Mijo or Bob asks for the product and posts after you approve. TikTok posts land in your TikTok inbox, where you add the TikTok Shop product yourself: TikTok has no way for apps to do it. Bob puts the Shopee link in the Facebook Page caption, with #affiliate. Off: both bots leave.

**Sachi understands first.** With a connected brain, Sachi reads the whole message and what is open in the office, then plans (`route` in `docs/js/agents.js`). Several tasks in one message become numbered steps that wait for **Go**. An unclear message gets one question. When a better idea exists, Sachi suggests it with the reason, and one tap uses it. It is one AI request per message, and no code comes from Claude Code; only its way of working (understand, plan, ask, act) was the model. Without a brain, Sachi follows simple commands by keyword.

**Gallery** (`docs/js/gallery.js`). The Gallery tab opens over the lower half of the office. Drag a video up into the office, or tap it and then **Send**, and the team starts at once: motion graphics, subtitles and a thumbnail. The Android app lists the videos on the phone after you allow it; a web page can't do that, so there **Add videos** opens the phone's own picker, and on a computer you can drop a file on the office. Bruno then asks for a picture of the product. A connected AI that can see pictures (Claude, or OpenRouter with a free model) reads the name, price and good points printed on it, and you check them before they go in the video. **Search online** is the media search that used to be in this tab.

**Subtitles for every video of yours** (`docs/js/hear.js`). Bitong writes down each video you send without being asked, with the moment of every word. With OpenRouter signed in, its free listening model does it. Otherwise Whisper runs on the phone itself: after one download of about 240 MB it is free and needs no account, and it works in the background while you go on. It finds the language first, because Whisper otherwise turns Tagalog into English. A connected brain then corrects misheard words in one request. The website serves the model from its own `docs/ear` (Apache 2.0, unchanged, the two big files cut in parts for Cloudflare's 25 MB limit), because Hugging Face refuses requests from `workers.dev` sites. The APK leaves it out and downloads it from Hugging Face. The claude.ai edition can't download the model, so it can't listen.

**One brain for the whole office.** Every worker uses the model chosen in the Connect tab. Claude Opus 5.5 is the first Claude choice there and the default for an Anthropic key; the claude.ai edition uses the model Claude itself gives it.

**Movie tools.** Pixel effects for every video (`docs/js/fx.js`), and for your own videos: a beat finder (`docs/js/beat.js`), word-by-word subtitles (`docs/js/heard.js`) and graphics that move and sound on the beat (`docs/js/motion.js`). All of it runs on the phone.

**My videos.** The Video tab lists every finished video by title. Tap one to open it.

**New Year fireworks.** From December 26 to January 6 the bots hold a show on their breaks: one lights the rockets while the others watch and jump. Any time of the year, tap **New Year fireworks** in the round place button or tell Sachi “fireworks”. Working bots stay at their desks. The show has no sound. Turn the season off in **Settings**.

**LED billboard.** Tap the big screen on the corner of the island, or **LED billboard** in the round place button, and write up to 80 characters. Pick a color and Still, Moving or Blinking, then tap **Post**. The message stays on that phone; it is never posted online.

Walk up to a game and tap the white button to play it yourself (`docs/js/play.js`):

- **Arcade**: Race, Alien, Punch and Space run on the cabinets' own screens. Your best scores stay on the phone.
- **PlayStation, RC cars and pickleball**: a free bot comes over and plays with you. Bots that are working stay at their desks, and a bot that gets a task leaves the game.
- **Gym**: treadmill, weights, dumbbells, punching bag and gym ball. Your robot moves only as fast as you tap.
- Sit down in the cinema, cafeteria, meeting room or on the rooftop, have coffee, or water the plants.

On a keyboard: arrows to steer, Space for the red button, Escape to stop.

The app is made for a phone held sideways: the Android app stays in landscape, and a browser follows how you hold the phone. The arrow at the edge hides the tabs and fills the whole screen.

## The “!” above a robot

A robot that needs you shows a “!”: yellow for a question, green for work ready to approve, red for a problem. Tap it to approve, reply, or reject. The team waits for your answer, then continues, even if you closed the app in between. Sachi's “!” lists everyone's. You can also answer by typing or saying “approve”, or send any robot its own instruction from its panel.

### On a PC or laptop

Open the same website on a computer (1000 pixels or wider, with a mouse). The whole dashboard stands in the sidebar, the 3D office is in the middle, and **Office activity** on the right shows what every employee is really doing. The task manager has a column for each stage. Phones and tablets keep their own layout.

- **Install:** in Chrome or Edge, tap **Install on this PC**. AI Office then has its own icon and window, and updates itself.
- **Your folder:** in the File manager, **Save to a folder on this PC** puts each video in its own folder with Research, Scripts, Voiceovers, Images, Thumbnails, Video project, Final exports and Publishing queue. You choose the folder once, and the app can write nowhere else. New exports are saved there too while the browser still allows it. Other browsers save a ZIP.
- Videos and settings stay on the device where you made them; a PC and a phone don't share them.

### The PC team: a real backend on your computer

The website needs the app open while the team works. On a PC you can also run the **PC team**: a Python backend with its own database that keeps working while the browser is closed (the PC and the `start.bat` window must stay on).

1. On GitHub choose **Code, Download ZIP**, then right-click the ZIP and choose **Extract All**.
2. Double-click `start.bat`. You install nothing yourself: the first time it downloads its own copy of Python and its tools into this folder (Windows 10 or 11, a few minutes), then opens `.env`. Put one AI key there and save. The office then opens in your browser, with a new **PC team** page.

To remove it, delete the folder.

On a Mac or Linux: `python3 -m venv .venv && .venv/bin/pip install -r backend/requirements.txt && cp .env.example .env`, then `.venv/bin/python -m backend.main`.

**The workflow.** Sachi writes the brief, Nofie researches, Cooper verifies, Cloudy writes, Cooper checks the script, Sachi reviews it, **you approve it**, Bruno plans the shots, Oreo and Bitong work side by side on pictures and narration, Casper edits the MP4 with FFmpeg, Tofu writes the keywords and posts, Fluppy measures the video, Sachi reports, and **you approve the video**. The 3D office moves only when the backend says so. A step that fails is tried again, then given to another employee who can do it, and then waits for you. After a restart the team goes on where it stopped.

**Two videos.** Casper's MP4 is made of pictures with camera moves, narration and captions. **Open as 2D animation** opens the same script and shots in the studio, which draws the 2D characters in the 3D world; its export goes back to the project and is the one that gets posted.

**Your own videos.** Under **Projects → Use my own video**, or in a folder that the **Automation** page watches, an MP4, MOV, AVI, MKV or WebM becomes a project: Casper measures it, makes a preview and ranks its stills, Bitong checks the sound, Nofie watches it, Bruno plans a version for each platform, Cloudy writes three captions for each, Oreo makes three thumbnails in three shapes, Tofu prepares the posts with a time from your calendar, Cooper checks the claims and the posting rules, Fluppy compares it with your earlier posts, and Sachi reports. The original is copied and then moved to `Processed` in its own folder; it is never changed. The same video is never taken twice.

| Page | What it does |
| --- | --- |
| Automation | Watched folders, the queue, failed jobs, employees and history. Pause, resume, stop or restart one project, or pause everything |
| Captions | Your old captions as examples. The ones most like the new video are looked up and shown to Cloudy; no model is trained. Every caption you post or correct joins them |
| Thumbnails | Every thumbnail, and your own from a still or any moment. Always a new file |
| Calendar | Weekly posting times in this PC's time zone, month and list. A planned time posts nothing: each post needs your yes in Publishing |
| Publishing | Post or schedule, one platform at a time. It warns when a post looks like an earlier one, tries a broken upload again, and keeps the link of the post |
| Analytics | What YouTube, Instagram, TikTok and Facebook really counted. “Not shared” when they send nothing. Fluppy's advice uses only these numbers |

**What each part needs**

| Part | Needs |
| --- | --- |
| The team's brain | One key in `.env`: Claude, OpenRouter, Gemini or OpenAI. A brain can be chosen for each employee |
| Research on the whole web | Claude. The other brains read Wikipedia |
| Pictures | Nothing: free, credited pictures from Openverse. Or your own picture service |
| Watching your own videos | A brain that can look at pictures, such as Claude |
| The words of your own video | Nothing: a subtitle file beside it, or this browser listens for free. Or ElevenLabs, after your yes |
| Narration | An ElevenLabs key and voice id. You approve the number of characters first |
| Posting | Accounts connected in the Connect page. You press Post and confirm it for each platform; approving a video posts nothing |

**Safety.** The backend answers only on this PC, and only to the window that `start.bat` opened. Keys stay in `.env`. Employees can write only in their own folders under `data/`. AI spending stops at the limit for each project (AI settings; $2 at first). The database is copied to `data/backups` every day. `data/` and `.env` are never committed.

**Where things are**

| Folder | What |
| --- | --- |
| `backend/agents` | Ten employees, each its own class on `base_agent.py`; `agent_registry.py` says who can do what |
| `backend/core` | Workflow engine, scheduler, task assignment, live events, and the owner's decisions |
| `backend/ai` | Providers, prompts, tokens and limits |
| `backend/database` | SQLite, migrations and queries |
| `backend/integrations`, `backend/storage`, `backend/api` | The web, pictures, voice, FFmpeg, posting; files; the local API |
| `config` | Employees and their prompts, the workflow, settings, and the words the animation engine knows |
| `docs` | The same frontend as the website, with `js/local.js` and `js/auto.js` for the PC team |
| `data` | Database and all project files (made on the first start) |

### The production board

The **Board** tab is where you run the team. Everything on it is counted from real work and kept on the phone.

- **Overview:** the owner's dashboard: a new project, active projects, employees, tasks, history, files, publishing, analytics, AI provider, logs and Affiliate Mode.
- **Approvals:** everything that waits for you, and finished work you haven't approved. Approve, ask for a revision, or reject.
- **Tasks:** sorted into Pending, Assigned, In progress, Under review, Waiting for approval, Completed and Failed. Every step has an ID, the step it waits for, an agent (with Sachi's reason for the choice), a status, a deadline you can change, the time it took and a link to its output. A failed task keeps its reason, and you can give it to a teammate who has the skill.
- **Team:** tasks completed and failed, revisions, quality and average time for each agent. A dash means there is no data yet.
- **Knowledge:** instructions and brand guidelines you approve, your feedback, and past projects. Feedback guides later tasks. It becomes a standing rule only when you tap **Make it a rule**.
- **Employees (Team):** each one can have a model of their own (OpenRouter or your Claude key), and shows the calls, tokens and cost they used.
- **File manager:** the files of each video in folders (research, scripts, voiceovers, images, thumbnails, project, final export, publishing), one by one or as one ZIP. The last export is kept on the phone.
- **Analytics:** Fluppy's report, and with YouTube connected the real views, likes, comments and, when YouTube shares it, the part watched.
- **Versions:** each script, style, storyboard, thumbnail and caption, made by the team or edited by you, with **Restore**. A storyboard restores its scenes, not deleted photos or clips.

Quality has five scores: accuracy, completeness, creativity, consistency and task requirements. The app checks every output itself, for free. With a connected brain, a teammate also reviews the script (and the captions, when the brain is Claude's own API or claude.ai) before the next step, and can send it back once. Change this in **Settings → Teammate reviews**. Nofie's facts are marked *Source found*, *Uncertain* or *Not verified*, and script lines the research doesn't support are marked too. "Source found" means a page was found for the fact, not that the page is right.

A scheduled post goes out on time even when the app is closed: the video waits on your server (see [Connected accounts](#connected-accounts)). Without a connected account, Tofu calls you at that time while the app is open. To let the team work without stopping, turn off **Settings → Ask me before each step**. Cloudy still asks about your script and the language, and Bruno about a 3D model.

**Who does what, in order.** Nofie researches. Cooper checks the sources before anything is written, looks for missing ones when the brain can search the web, and leaves out what nobody can confirm. Cloudy writes and a teammate reviews. Bruno makes the scenes, Oreo the thumbnail, Bitong the sound, Casper the edit; Cooper checks every line once more, Tofu writes the post and Fluppy the report. With Affiliate Mode on, Mijo (TikTok Shop) and Bob (Shopee) have their own step at the end. Nothing is posted without your confirmation.

**Your script or ours.** For every new video Cloudy first asks whether you already have a script. Paste it and tap **Use my script**: every spoken word stays as you wrote it, nothing is researched or fact-checked, and Cloudy only cuts it into scenes. Headings (`Scene 1`), directions in brackets and names in front of lines (`Pasahero: …`) are understood and not read out; each name becomes one character. No script yet? Tap **Write one for me**.

**Stories, not explainers.** A 2D animation is told as a short story: a hero who speaks in the first person, trouble that grows, a twist and an ending, with sound words like “BEEP!” and small cards like “CHANGE: ₱0”. A made-up story is marked as made up, so Cooper has nothing to check; a story about a real person or event uses only the research. Ask for an “explainer”, “facts” or a “tutorial” to get the old kind. Without a connected brain the app can't invent a story, so the characters retell the research to each other.

**Script language.** Before every new script Cloudy asks: English, Tagalog or Taglish. Tap one, type it, or say it. The narration, on-screen captions, thumbnail words, post text and read-aloud voice follow your choice. To change it later, tell Cloudy “rewrite it in Tagalog”. Tagalog and Taglish need a connected brain; without one the draft stays in English and Cloudy says so.

## Open it on your phone

The microphone needs HTTPS. Pick one:

**A. Cloudflare (free, needed to connect and post to social media)**

1. Create a project and API key at [dashboard.composio.dev](https://dashboard.composio.dev).
2. In the [Cloudflare dashboard](https://dash.cloudflare.com): **Workers & Pages → Create application → GitHub**, choose this repo, keep the name `ai-office`, then **Save and Deploy**. If the app is on a branch other than the default, set it as the production branch in the Worker's **Settings → Build**.
3. In that Worker: **Settings → Variables and Secrets**. Add `COMPOSIO_API_KEY` (the key from step 1) as a **Secret**, then deploy. Use a full-access project key: a scoped key that can only read shows the accounts but can't connect them.
4. Open the `workers.dev` link on your phone. In the **Publish** tab, tap a **Connect** button and allow access.

**B. GitHub Pages (everything except social media posting)**

**Settings → Pages → Deploy from a branch**, choose the branch and the **/docs** folder.

Then use **Add to Home Screen** in Chrome (Android) or Safari (iPhone).

**C. Android app (APK)**

Download: [`download/AI-Office.apk`](download/AI-Office.apk). `android/` wraps the same app for Android 10 and later. It uses the phone's own speech recognition and voice, and saves videos to the gallery (**Movies/AI Office**). To connect accounts from your own build, do setup A first, then set `OFFICE_SERVER` below.

To build it you need a JDK (17+) and the Android SDK (`platforms;android-35`, `build-tools;35.0.0`):

```sh
export ANDROID_HOME=/path/to/sdk OFFICE_KEYSTORE=/path/to/ai-office.jks OFFICE_KEYSTORE_PASSWORD=...
export OFFICE_SERVER=https://your-worker.workers.dev
android/build.sh      # writes android/build/AI-Office.apk
```

Raise `VERSION_CODE` in `build.sh` for each update and always sign with the same key. Keep the key out of this repo: anyone holding it can sign fake updates.

## Things to say

- “Make a video about Mayon Volcano”
- “Find videos and images of a jeepney”
- “Change scene 2 to a plane taking off”
- “Edit the script: make it funnier” (needs an AI key)
- “Stop”

**Places.** Tap the pin button, or the place itself, to send everyone who is free there. Whoever gets a task runs straight back to the desk. Each name tag shows what that agent is doing, and agents who share a place talk to each other.

- **Team meeting:** Sachi calls everyone in, and each one reports the real state of your video on the screen. The whiteboard lists what waits for you. You can also say “call a meeting”.
- **Movie time:** your own video plays on the cinema screen. Without one, the team watches a short cartoon.

Tagalog commands work too. Choose Filipino under **Settings → Listening language**.

## 2D animations

Videos are animated shorts by default: flat 2D characters in a 3D world, with word-by-word captions. Bruno storyboards each scene; open **Storyboard** in the Video tab to change the place, sky, characters, 3D model, camera or effect. Choose **Photos and clips** under Format for the older style.

**Styles.** Bruno has nine: Cartoon 3D Short (black ink lines on the scenery, blurred background, tilted camera), Pinoy Animated Short, 16-bit Pixel RPG (big pixels, 44 colours, pixel lettering, 12 steps a second), Mid-century Toon, 1930s black and white, 80s anime, sci-fi, crayon and paper pop-up. He picks one and asks you. Change it any time under **Look** in the Video tab, or say “make it pixel”. The styles redraw the same characters and places; they don't add new ones.

**3D models.** Before he animates, Bruno asks if you need a GLB file, for example a car. Tap **Add GLB file** (also on his card at any time), type one of his own, or continue without. Your file stays on your device, up to 500 MB (under 40 MB is best: a phone can run out of memory on bigger ones), uncompressed (no Draco or Meshopt), one at a time; it is used in place of a similar built-in vehicle. Nine GLB vehicles are built in: jeepney, tuktuk, sedan, AE86, R1M, classic motorcycle, delivery scooter, flatbed and trailer truck. There is no model list to manage. A vehicle appears only when your request or the story calls for it, and only then is its file loaded. You can also say “add a jeepney to scene 2”, “remove the car” or “replace the car with a tricycle”. To prepare another model from its original GLB, see `tools/models/slim.py`. The claude.ai edition also expects `models/supra.glb` and `models/zx6r.glb`, which aren't in this repository.

## Sign in with Google, no API key

The **Connect** tab has two buttons. Each opens the service's own sign-in page, where you choose Google and your Gmail, and then you come straight back to AI Office.

- **Team brain:** [OpenRouter](https://openrouter.ai). Free models cost nothing. Claude models are in the same list and use OpenRouter credits; a Claude Pro or Max plan can't be used, because Anthropic doesn't let other apps sign in with one.
- **Character voices:** [ElevenLabs](https://elevenlabs.io). In an animation the characters share the script, sentence by sentence, and Bitong gives each one a different voice that fits their age and gender (Filipino voices for Tagalog and Taglish). Captions, subtitles and lips follow whoever is speaking. After a video is finished he asks once, with the price; nothing is paid before you tap **Make the voices**, and a line you already paid for is never paid for again. Change a voice in the Video tab, or who says a sentence under **Storyboard**. You can also say “give each character a different voice”. **One narrator** is still there, and footage videos always use it.

Both use OAuth with PKCE (`docs/js/signin.js`). They return to `/signin` on the website, which hands the Android app its answer through `aioffice://signin`, so the Worker must be deployed for sign-in to work. The keys stay on the phone; **Disconnect** removes them.

**claude.ai edition.** `node tools/claude/build.mjs` makes `out/claude`, a copy that runs as a claude.ai artifact on the signed-in person's own plan. It needs the `sample` (web search), `speech`, `microphone`, `downloads` and `mcp` (server `Elevenlabs MCP`, the tools named in `docs/js/eleven.js`) capabilities. It makes 2D animations but can't download pictures or connect social accounts.

## Finger snaps

The app asks for the microphone when it opens. Snap once and everyone goes to their desk; if a topic is typed in the box, work on it starts. Snap twice, less than about half a second apart, and everyone who isn't working takes a break. Sound is checked on the phone and never recorded or sent. Turn it off in Settings.

## API keys (optional, in the app's Settings)

| Brain | Cost | Notes |
|---|---|---|
| None | Free | Wikipedia facts, a template script and simple commands |
| Google Gemini, Groq, OpenRouter | Free tier | Real conversation and scripts. Facts come from Wikipedia. Chosen from [awesome-free-llm-apis](https://github.com/mnfst/awesome-free-llm-apis) |
| Claude | Paid | Adds web research with sources |

A free [Pexels](https://www.pexels.com/api/) key adds more stock media. **Test key** checks a key without spending tokens. These keys stay in your phone's browser; never put them in this repo.

## Connected accounts

[Composio](https://github.com/ComposioHQ/composio) handles the logins. Its key stays on the Worker (`server/worker.js`), because Composio says never to put it in a phone or browser.

There is no login. Each phone makes its own secret key the first time you tap **Connect**, and the Worker lets it reach only the accounts connected with that key. Clearing the app's data loses the key, so connect again after that.

- **YouTube:** you choose Private, Unlisted or Public each time; Private is the default.
- **Facebook:** Pages only, not personal profiles.
- **TikTok:** the video goes to your TikTok inbox, where you add the caption and post it.
- **Scheduled posts:** choose **Time to post** (up to 60 days ahead, five videos waiting at most) and tap **Schedule**. The Worker keeps the video in its own storage (`server/later.js`, a Durable Object, included in Cloudflare Free), posts it once at that time and then deletes it. **Scheduled posts** in the Publish tab shows what really happened; **Cancel** works until it starts.
- **Instagram:** Business or Creator accounts only, and it needs MP4.

In the **Publish** tab, connect your accounts, export the video, choose where it goes and tap **Post**. Nothing is posted until you confirm. The limit is 95 MB per video. The phone's share sheet still works too.

The Composio tool versions are pinned in `server/worker.js`. `node tests/worker.mjs` checks the Worker against a fake Composio.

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
- **Voice in exports:** your own recording, the ElevenLabs voice, music and sound effects are included. The phone's voice is preview only, because browsers can't record it.
- **Export** takes as long as the video, with the app open.

## Studio renders

Every 2D video Bruno makes already combines the three, with nothing to set up:

- **Three.js** animates it in the app.
- **Blender** prepared the vehicles (`tools/models/slim.py`) and rendered the light and reflections on them (`tools/blender/light.py`).
- **Lemo-Opuscar** gives each story a style, which sets the colours, texture and scene changes (`docs/js/finish.js`). Under **Look**, *Bruno's pick* uses it; choose *Natural* to turn it off.

Blender itself can't run on a phone. For a full studio render, tell Sachi “Blender version”, “Opuscar version” or “Animated shorts version”: she makes a file with the script and storyboard to send to Claude Code. To use the Blender renderer directly (needs `ffmpeg`; 2D animations also need Node, `npm install` and Playwright):

```sh
pip install bpy
python tools/blender/render.py project.json --out out --still 2   # one image first
python tools/blender/render.py project.json --out out             # full video
```

Add `--engine eevee` on a computer with a GPU. Effects such as confetti, and models you added yourself, appear only in the app.

## Credits

- 3D office furniture: POLYGON Office by Synty Studios, merged into `docs/art/office.glb` for this app. The pack itself is not in this repo; whoever publishes the app needs their own Synty licence. The robots are original.
- RC track: [Race Track](https://sketchfab.com/3d-models/race-track-6464b56cc3624b4dbf2845cd9c61ae29) by ReliefRain, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), fitted to the RC corner with a wider road and smaller textures (`tools/models/race-track.py`).
- Character rig and village set (`toon/kit/`): the `pinoy-animated-shorts` skill, built on the "animated-shorts-kit". Its files state no licence.
- 3D models in `docs/models/`, from Sketchfab under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), cleaned up, reduced and recoloured: [Jeepney](https://sketchfab.com/3d-models/jeepney-0b8bcde5df19458da9fa5606989b1e7d) by Maclin Macalindong, [Yamaha R1M](https://sketchfab.com/3d-models/yamaha-r1m-cc5e33e96a6241afa88ec00cd6867b80) by shindedhirendra780, [Auto mezzanine deck trailer](https://sketchfab.com/3d-models/auto-mezzanine-deck-trailer-6ca42681c69845caabe58ddda39ab348) by 3D (scratchi), [Honda click 110](https://sketchfab.com/3d-models/honda-click-110-64dc76a417b44033ac9b43e3ed4f41fc) by tkkjee, [motorcycle](https://sketchfab.com/3d-models/motorcycle-d3077af5fcf8464c884c6c1d611ff69b) by Chenchanchong, [Low Poly Autorickshaw](https://sketchfab.com/3d-models/low-poly-autorickshaw-aka-tuktuk-c7c87455ad014b3f9fc8c9fb2d164a61) by Nirmal.Justin, [Generic Sedan Car](https://sketchfab.com/3d-models/generic-sedan-car-58c33766470d46e7b2aed542650494e5) by Márcio Meireles, [Flatbed Trailer Truck](https://sketchfab.com/3d-models/flatbed-trailer-truck-866df18f7d3c462ca520d09b99535f79) by doty_aecom, [Toyota AE86](https://sketchfab.com/3d-models/toyota-ae86-da84f6e22f20486a91b7a012556d80f6) by metalmorag. The app adds the credit to the publishing pack when a video uses one.
- [Roboto](https://github.com/googlefonts/roboto-classic), SIL Open Font License 1.1 (`docs/fonts/LICENSE.txt`).
- [three.js](https://threejs.org), MIT.
- [pixelfx](https://github.com/patch-gg/pixelfx) by Patch, MIT: the pixel effects in `docs/vendor/motion.js`.
- [Remotion](https://github.com/remotion-dev/remotion) captions and shapes packages, MIT: word-by-word caption pages and the price star.
- [Whisper](https://github.com/openai/whisper) small by OpenAI, MIT, in the [ONNX version](https://huggingface.co/onnx-community/whisper-small_timestamped) by onnx-community, run by [transformers.js](https://github.com/huggingface/transformers.js), Apache 2.0, and [ONNX Runtime](https://github.com/microsoft/onnxruntime), MIT.
- [librosa](https://github.com/librosa/librosa), ISC: its onset and beat tracking method, rewritten in JavaScript.
- [video-shotcraft](https://github.com/Vincentwei1021/video-shotcraft), Apache 2.0, [mojs](https://github.com/mojs/mojs), MIT, and [motion-graphics](https://github.com/Barty-Bart/motion-graphics), MIT: the ideas behind the camera hits, bursts and springs; sound effects in `docs/sfx/` are CC0.

## For developers

**Where data lives.** There is no SQL server: the app runs on the phone, so its database is IndexedDB `ai-office`, store `kv`. `studio` holds `tasks` (id, job, kind, agent, why, status, after, deadline, created, started, ended, ms, revisions, output, score, error, note), `versions` (id, job, kind, n, by, data, quality) and `know` (instructions and feedback); `video:<id>` holds a whole video with its script, facts, media, voices, thumbnail, captions and report; `final:<id>` its last export; `project` the open one. `localStorage` has the settings, the open questions, the last 200 service calls and the usage of each agent. Scheduled posts are in the Worker's Durable Object. The server's only secret is `COMPOSIO_API_KEY`; the user's own AI sign-in stays on their phone.

The app in `docs/` has no build step: plain HTML, CSS and JS modules. The 2D animation engine in `toon/` is bundled into `docs/vendor/toon.js`.

```sh
npm install
npm start          # app only, http://localhost:8080
npm run server     # app + Connect API; put the two secrets in .dev.vars
npm test           # logic and server
npm run test:e2e   # full flow in a browser (needs playwright and ffmpeg)
python -m unittest tests.test_backend # the PC team's backend: workflow, approvals, retries, safety, a real MP4 (pip install -r backend/requirements.txt first)
node tests/backend.mjs # the same in the browser; set PYTHON to the Python that has the requirements
node tests/drop.mjs    # your own videos in the browser: watched folder, captions, thumbnails, calendar, posting
npm run test:native # the parts only the Android app uses
node tests/snap.mjs  # finger snap, with a fake microphone
node tests/pc.mjs    # the PC layout and its folder
npm run test:office # the 3D office: turning, taps, and no WebGL
node tests/places.mjs # meeting room, cafeteria, rooftop, cinema and gym
node tests/signin.mjs # Google sign-in that returns to the app, with mock services
node tests/pov.mjs    # walking around as the owner, and the landscape layout
node tests/voice.mjs       # voice and subtitles in the exported video are in step
node tests/sachi.mjs       # Sachi plans, asks and suggests (OpenRouter is simulated)
node tests/hear.mjs        # subtitles made on the phone (the model is simulated)
node tests/listen.mjs      # listening to your own video (OpenRouter is simulated)
node tests/affiliate.mjs   # Affiliate Mode, your own video, the library and Facebook Pages
node tests/play.mjs   # playing with the bots in POV, and full screen (add a, b or c for one part)
node tests/fireworks.mjs   # the New Year show and the RC track
node tests/sign.mjs   # the LED billboard: tap, write, post, saved
node tests/board.mjs  # production board: tasks, reviews, knowledge, versions
node tests/claude.mjs # claude.ai edition, with a mock account
npm run vendor     # rebundle the Anthropic SDK
npm run vendor:hear   # rebundle the on-phone listening after changing hear/
# then delete the unused Mistral 3 class name from docs/vendor/hear.js (its export and its list entry): GitHub's secret scanner takes it for a key
npm run vendor:motion # rebundle the pixel effects, caption pages and shapes after changing motion/
npm run vendor:office # rebundle the 3D office after changing office3d/ (models: tools/blender/office)
npm run vendor:toon # rebundle the 2D animation engine after changing toon/
```
