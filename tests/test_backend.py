"""The backend from request to finished MP4. Only the AI's and the web's answers are made up; the database, the workflow and FFmpeg are real.
Run: python -m unittest tests.test_backend"""
import http.server
import io
import json
import os
import shutil
import sqlite3
import sys
import tempfile
import threading
import time
import unittest

TMP = tempfile.mkdtemp()
os.environ["AI_OFFICE_DATA"] = TMP
os.environ["ANTHROPIC_API_KEY"] = "test"
for k in ("ELEVENLABS_API_KEY", "ELEVENLABS_VOICE_ID", "IMAGE_API_KEY"):
    os.environ[k] = ""

from fastapi.testclient import TestClient  # noqa: E402
from PIL import Image  # noqa: E402

from backend import main  # noqa: E402
from backend.agents.agent_registry import AGENTS, able  # noqa: E402
from backend.ai import claude_provider, compatible_provider, provider_manager  # noqa: E402
from backend.ai.response_handler import STR, BrainError, BusyError, Reply, matches, obj, read_json  # noqa: E402
from backend.api import security  # noqa: E402
from backend.config import SETTINGS  # noqa: E402
from backend.core import workflow_engine  # noqa: E402
from backend.database import repositories as repo  # noqa: E402
from backend.database.database import FILE, one, query  # noqa: E402
from backend.integrations import ffmpeg_engine, image_generation, social_media, text_to_speech, web_search  # noqa: E402
from backend.storage import file_manager as files  # noqa: E402

SETTINGS["retry_seconds"] = 0.01
SETTINGS["watch_seconds"] = 0.1
FIND = image_generation.find
OPTIONS = {"language": "taglish", "ratio": "1:1", "seconds": 30, "platforms": ["youtube", "facebook"]}


class Brain:
    """Answers in the asked shape. trouble: {word in the prompt: [errors to raise first]}."""
    env, label, can_search = "ANTHROPIC_API_KEY", "Claude", True

    def __init__(self):
        self.trouble, self.asked, self.hold, self.pictures = {}, [], None, 0

    def fill(self, s, key=""):
        t = s["type"]
        if t == "object":
            return {k: self.fill(v, k) for k, v in s["properties"].items()}
        if t == "array":
            each = s["items"].get("properties", {}).get("platform", {}).get("enum")
            if each:  # one entry for every platform
                return [{**self.fill(s["items"], key), "platform": e} for e in each]
            return [self.fill(s["items"], key) for _ in range({"picks": 0, "problems": 0, "cast": 1, "captions": 3, "concepts": 3}.get(key, 5))]
        if t == "integer":
            return 1
        if t == "boolean":
            return True
        return "https://example.org/a" if key == "source_url" else s["enum"][0] if "enum" in s else {"narration": "Ito ang Bulkang Mayon.", "caption": "₱ MAYON"}.get(key, f"{key} text")

    def ask(self, model, system, prompt, schema, web_search, effort, images=()):
        self.pictures += len(images)
        self.asked.append((system, prompt, web_search))
        if self.hold:
            self.hold.wait(20)
        for word, errors in self.trouble.items():
            if word in prompt and errors:
                raise errors.pop(0)
        d = self.fill(schema or json.loads(system.split("in this shape: ")[1]))
        if "picks" in d:
            d["picks"] = [0, 0, -1, 0, 0]
        return Reply(json.dumps(d), "claude", model, 100, 50, 0.001, [{"title": "A", "url": "https://example.org/a"}])


def picture():
    b = io.BytesIO()
    Image.effect_noise((640, 480), 60).convert("RGB").save(b, "JPEG")
    return b.getvalue()


def pretend() -> Brain:
    provider_manager.PROVIDERS["claude"] = brain = Brain()
    image_generation.find = lambda q: [{"id": "x", "title": q, "author": "B", "license": "CC BY 4.0", "link": "https://example.org/p"}]
    image_generation.download = lambda id: picture()
    return brain


class Backend(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.brain = pretend()
        cls.web = TestClient(main.app, base_url=f"http://127.0.0.1:{SETTINGS['port']}", headers={"origin": f"http://127.0.0.1:{SETTINGS['port']}"})
        cls.web.__enter__()
        cls.web.cookies.set(security.COOKIE, security.key())

    @classmethod
    def tearDownClass(cls):
        cls.web.__exit__(None, None, None)
        shutil.rmtree(TMP, ignore_errors=True)

    def setUp(self):
        self.brain.trouble, self.brain.asked, self.brain.hold = {}, [], None

    def ok(self, r):
        self.assertEqual(r.status_code, 200, r.text)
        return r.json()

    def new(self, **more):
        return self.ok(self.web.post("/api/projects", json={"description": "Bulkang Mayon", **OPTIONS, **more}))["id"]

    def wait(self, pid, step, *states, seconds=90):
        end = time.time() + seconds
        while time.time() < end:
            t = repo.task_of(pid, step)
            if t["status"] in states:
                return t
            time.sleep(0.03)
        self.fail(f"{step} is {t['status']}, not {states}: {t['error_message']} {query('SELECT action, details FROM activity_logs ORDER BY id DESC LIMIT 5')}")

    def until(self, true, seconds=20):
        end = time.time() + seconds
        while not true():
            self.assertLess(time.time(), end, "this never happened")
            time.sleep(0.03)

    def answer(self, pid, yes=True, **more):
        a = next(a for a in repo.approvals() if a["project_id"] == pid and a["status"] == "waiting")
        return self.web.post(f"/api/approvals/{a['id']}", json={"approve": yes, **more})

    def test_1_whole_project(self):
        pid = self.new()
        self.wait(pid, "review", "waiting_approval")
        self.until(lambda: repo.employee("sachi")["status"] == "WAITING_APPROVAL")
        self.assertEqual(repo.task_of(pid, "plan")["status"], "pending", "nothing goes on without the owner")
        self.assertEqual(self.answer(pid, False).status_code, 409, "a no needs a reason")
        self.ok(self.answer(pid, False, note="Mas maikli"))
        t = self.wait(pid, "script", "completed")
        self.assertEqual(t["note"], "Mas maikli")
        self.assertTrue(any("Mas maikli" in p for _, p, _ in self.brain.asked))
        self.wait(pid, "review", "waiting_approval")
        self.ok(self.answer(pid))
        self.wait(pid, "final", "waiting_approval", "failed", seconds=240)
        p = self.ok(self.web.get(f"/api/projects/{pid}"))
        out = {t["step"]: t["output"] for t in p["tasks"]}
        self.assertEqual({t["employee_id"] for t in p["tasks"]}, set(AGENTS), "all ten worked")
        self.assertTrue(all(matches(o, AGENTS[next(a for a in AGENTS if s in AGENTS[a].steps)].steps[s][1]) for s, o in out.items()))
        v = ffmpeg_engine.probe(files.inside(out["assemble"]["video"]))
        self.assertEqual((v["width"], v["height"], v["sound"]), (1080, 1080, True))
        self.assertAlmostEqual(v["seconds"], 12.5, delta=0.5)
        self.assertEqual([x["kind"] for x in out["visuals"]["scenes"]], ["free", "free", "card", "free", "free"])
        self.assertIs(out["audio"]["recorded"], False)
        self.assertIn("requires configuration", out["audio"]["reason"])
        self.assertIn("CC BY 4.0", out["seo"]["credits"])
        if os.environ.get("KEEP"):
            shutil.copytree(TMP, os.environ["KEEP"], dirs_exist_ok=True)
        # Posting: only after the final yes, one confirmed platform at a time
        draft = next(q for q in self.ok(self.web.get("/api/publishing")) if q["platform"] == "youtube")
        go = lambda **m: self.web.post(f"/api/publishing/{draft['id']}/publish", json={"confirm": True, **m}, headers={"x-office-key": "a" * 64})  # noqa: E731
        sent = []
        social_media._call = lambda key, method, path, **m: sent.append(path) or {"note": "Uploaded as private.", "id": "7"}
        self.assertEqual(go().status_code, 409)
        self.ok(self.answer(pid))
        self.assertEqual(repo.project(pid)["status"], "completed")
        self.assertEqual(sent, [], "an approved video is still not posted")
        self.assertEqual(self.web.post(f"/api/publishing/{draft['id']}/publish", json={}, headers={"x-office-key": "a" * 64}).status_code, 422)
        self.assertEqual(self.ok(go())["status"], "published")
        self.assertEqual(sent, ["/youtube/file", "/youtube/post"])
        self.assertEqual(go().status_code, 409, "never twice")
        self.assertEqual(one("SELECT approval_type, a.status FROM publishing_queue q JOIN approvals a ON a.id=q.approval_id WHERE q.id=?", draft["id"]), {"approval_type": "publish", "status": "approved"})
        repo.update("publishing_queue", draft["id"], status="approved")  # the PC went off while posting
        repo.recover()
        self.assertIn("no clear answer", go().json()["detail"])
        self.assertEqual(len(sent), 2)
        # The studio's own 2D recording takes the place of Casper's cut
        self.assertEqual(len(self.ok(self.web.get(f"/api/projects/{pid}/studio"))["scenes"]), 5)
        with files.inside(out["assemble"]["video"]).open("rb") as f:
            self.ok(self.web.post(f"/api/projects/{pid}/animation", content=f.read(), headers={"content-type": "video/mp4"}))
        self.assertIn({"file_path": f"exports/{pid}/animation.mp4"}, query("SELECT file_path FROM assets WHERE project_id=?", pid))
        self.assertEqual(self.web.post(f"/api/projects/{pid}/animation", content=b"no", headers={"content-type": "video/mp4"}).status_code, 422)
        n = self.ok(self.web.get("/api/analytics"))
        self.assertEqual(n["ai"]["calls"], len(self.brain.asked))
        self.assertTrue(self.ok(self.web.get("/api/logs")))

    def test_2_retry_then_somebody_else_then_the_owner(self):
        self.brain.trouble = {"Research this": [BusyError("busy")] * 2}
        pid = self.new()
        t = self.wait(pid, "research", "completed")
        self.assertEqual((t["employee_id"], t["attempts"], t["tried"]), ("cooper", 3, ["nofie"]))
        self.assertIn("covering for Nofie", next(s for s, p, _ in self.brain.asked[::-1] if "Research this" in p))
        self.ok(self.web.post(f"/api/projects/{pid}/cancel"))
        self.brain.trouble = {"Research this": [BusyError("busy")] * 3}
        pid = self.new()
        t = self.wait(pid, "research", "failed")
        self.assertEqual((t["error_message"], repo.project(pid)["status"]), ("busy", "failed"))
        self.until(lambda: repo.employee(t["employee_id"])["status"] == "ERROR")
        self.ok(self.web.post(f"/api/projects/{pid}/continue"))
        self.wait(pid, "review", "waiting_approval")
        self.ok(self.web.post(f"/api/projects/{pid}/cancel"))
        self.brain.trouble = {"Research this": [BrainError("key")]}
        pid = self.new()
        self.assertEqual(self.wait(pid, "research", "failed")["attempts"], 1, "a wrong key isn't tried again")

    def test_3_cancel_while_working_and_lock(self):
        self.brain.hold = threading.Event()
        pid = self.new()
        t = self.wait(pid, "init", "in_progress")
        self.assertFalse(repo.claim(t["id"], "sachi", {}), "a task that runs can't be taken again")
        while not self.brain.asked:  # claimed is not yet at work
            time.sleep(0.01)
        self.ok(self.web.post(f"/api/projects/{pid}/cancel"))
        self.assertEqual(self.web.post(f"/api/projects/{pid}/continue").status_code, 409, "the old work has to stop first")
        self.brain.hold.set()
        time.sleep(0.5)
        self.assertEqual({t["status"] for t in repo.tasks(pid)}, {"cancelled"}, "a late answer changes nothing")
        # A restart in the middle of a step
        repo.update("tasks", t["id"], status="in_progress")
        self.assertEqual(repo.recover(), 1)
        self.assertEqual(repo.task(t["id"])["status"], "assigned")
        repo.update("tasks", t["id"], status="cancelled")

    def test_4_money_needs_a_yes_and_is_never_spent_twice(self):
        os.environ["ELEVENLABS_API_KEY"], os.environ["ELEVENLABS_VOICE_ID"] = "k", "v"
        paid = []
        beep = os.path.join(TMP, "beep.mp3")
        ffmpeg_engine.run(["-f", "lavfi", "-i", "sine=d=1.2", beep], files.DATA)
        text_to_speech.speak = lambda text: paid.append(text) or files.Path(beep).read_bytes()
        try:
            pid = self.new()
            self.wait(pid, "review", "waiting_approval")
            self.ok(self.answer(pid))
            t = self.wait(pid, "audio", "waiting_approval")
            self.assertEqual(paid, [])
            self.assertIn("110 characters", next(a for a in repo.approvals() if a["task_id"] == t["id"])["detail"])
            self.ok(self.answer(pid))
            a = self.wait(pid, "audio", "completed")["output_data"]
            self.assertTrue(a["recorded"])
            self.assertEqual(len(paid), 1, "five equal lines are paid once")
            v = self.wait(pid, "assemble", "completed", seconds=120)["output_data"]
            self.assertEqual(v["seconds"], round(5 * 1.65))
            self.wait(pid, "final", "waiting_approval")
            self.ok(self.web.post(f"/api/projects/{pid}/redo", json={"step": "audio"}))
            self.wait(pid, "audio", "completed")
            self.assertEqual(len(paid), 1)
            self.ok(self.web.post(f"/api/projects/{pid}/cancel"))
        finally:
            os.environ["ELEVENLABS_API_KEY"] = os.environ["ELEVENLABS_VOICE_ID"] = ""

    def test_9_video_drop_to_posts(self):
        """A video in a watched folder, through all ten employees, to posts that wait for a yes."""
        box = files.Path(tempfile.mkdtemp())
        self.addCleanup(shutil.rmtree, box, True)
        film = box / "Lutong Ulam.mov"
        ffmpeg_engine.run(["-f", "lavfi", "-i", "testsrc2=s=640x360:r=25:d=3", "-f", "lavfi", "-i", "color=black:s=640x360:r=25:d=2", "-f", "lavfi", "-i", "sine=d=5", "-filter_complex", "[0:v][1:v]concat[v]", "-map", "[v]", "-map", "2:a", "-pix_fmt", "yuv420p", str(film)], files.DATA)
        original = film.read_bytes()
        (box / "Lutong Ulam.srt").write_text("1\n00:00:00,000 --> 00:00:02,000\nMasarap ang adobo\n", encoding="utf-8")
        (box / "bad.mp4").write_bytes(b"not a video")
        (box / "notes.txt").write_text("mine")
        want = {"path": str(box), "language": "taglish", "platforms": ["youtube", "tiktok"], "note": "Luto ni Nanay"}
        for bad in ("Video Drop", str(files.DATA), str(box / "none"), "/"):
            self.assertEqual(self.web.post("/api/folders", json={**want, "path": bad}).status_code, 409, bad)
        self.assertEqual(self.web.post("/api/folders", json={**want, "language": ""}).status_code, 422, "the language is always chosen")
        # The owner's captions come first
        self.assertEqual(self.ok(self.web.post("/api/captions/import", json={"text": "Adobo ni Nanay, sarap!\n---\nTara kain na 😋 #ulam\n---\nSulit ang presyo nito", "platform": "tiktok", "language": "taglish"})), {"found": 3, "new": 3})
        self.ok(self.web.post("/api/captions/style"))
        self.ok(self.web.put("/api/calendar", json={"timezone": "Asia/Manila", "slots": [{"days": [0, 1, 2, 3, 4, 5, 6], "time": "18:00", "platforms": ["youtube", "tiktok"]}]}))
        self.brain.asked = []
        SETTINGS["paused"] = True
        self.ok(self.web.post("/api/folders", json=want))
        time.sleep(0.5)
        self.assertTrue(film.exists(), "paused means nothing is taken")
        self.ok(self.web.put("/api/automation", json={"on": True}))
        end = time.time() + 20
        while (film.exists() or (box / "bad.mp4").exists()) and time.time() < end:
            time.sleep(0.05)
        kept = list((box / "Processed").rglob("*.mov"))
        self.assertEqual([k.read_bytes() for k in kept], [original], "moved, not changed")
        self.assertEqual(sorted(p.name for p in box.iterdir()), ["Could not open", "Processed", "notes.txt"])
        pid = self.ok(self.web.get("/api/automation"))["videos"][0]["project_id"]
        self.wait(pid, "wrap", "waiting_approval", "failed", seconds=120)
        p = self.ok(self.web.get(f"/api/projects/{pid}"))
        out = {t["step"]: t["output"] for t in p["tasks"]}
        self.assertEqual((p["status"], {t["employee_id"] for t in p["tasks"]}), ("active", set(AGENTS)))
        frames = out["intake"]["frames"]
        self.assertEqual(frames[0]["problem"], "")
        self.assertTrue(all(f["problem"] for f in frames if f["ms"] > 3100), "black pictures are never good")
        self.assertEqual(out["listen"]["words"], "Masarap ang adobo")
        self.assertGreater(self.brain.pictures, 4, "Nofie and Oreo really looked")
        written = next(p for _, p, _ in self.brain.asked if "Write the captions" in p)
        self.assertIn("Adobo ni Nanay", written, "the most alike example")
        self.assertIn("tone text", written)
        self.assertEqual(len(out["thumbs"]["concepts"]), 3)
        for ratio, size in (("wide", (1280, 720)), ("tall", (1080, 1920)), ("square", (1080, 1080))):
            with Image.open(files.inside(out["thumbs"]["concepts"][0]["files"][ratio])) as im:
                self.assertEqual(im.size, size)
        tall = files.DATA / "tall.mp4"
        ffmpeg_engine.version(files.inside(p and next(a for a in p["assets"] if a["asset_type"] == "original")["file_path"]), tall, 1, 3, "9:16", "blur", True, lambda: None)
        self.assertEqual({k: ffmpeg_engine.probe(tall)[k] for k in ("width", "height")}, {"width": 1080, "height": 1920})
        posts = [q for q in repo.posts() if q["project_id"] == pid]
        times = [q["metadata"]["planned_at"] for q in posts]
        self.assertTrue(all(t.endswith("T10:00:00+00:00") for t in times), "18:00 in Manila")
        # A thumbnail of the owner's own is a new file; the first ones stay
        a, b = (self.ok(self.web.post(f"/api/projects/{pid}/thumbnail", json={"second": 1, "headline": "Sarap", "ratio": "1:1"}))["file"] for _ in "ab")
        self.assertNotEqual(a, b)
        self.assertEqual(self.web.post(f"/api/projects/{pid}/thumbnail", json={"still": "../access.key", "ratio": "1:1"}).status_code, 409)
        self.assertEqual(self.answer(pid, False).status_code, 409)
        # Posting: refused before the yes, retried only while uploading, never twice
        sent, busy = [], [social_media.PostError("busy", busy=True)]

        def server(key, method, path, **m):
            sent.append(f"{method} {path}")
            if path.endswith("/file") and busy:
                raise busy.pop()
            return {"note": "Done.", "id": "7", "url": "https://youtu.be/abcdefghijk"}
        old, social_media._call = social_media._call, server
        nap, social_media.time.sleep = social_media.time.sleep, lambda s: nap(min(s, 0.05))
        try:
            draft, other = posts
            go = lambda q, **m: self.web.post(f"/api/publishing/{q['id']}/publish", json={"confirm": True, **m}, headers={"x-office-key": "a" * 64})  # noqa: E731
            self.assertEqual((go(draft).status_code, sent), (409, []))
            self.ok(self.answer(pid))
            m = draft["metadata"]
            self.ok(self.web.put(f"/api/publishing/{draft['id']}", json={"title": m["title"], "description": "Luto ni Nanay ngayong gabi", "tags": [], "privacy": "private"}))
            self.assertEqual(self.ok(go(draft))["status"], "published")
            self.assertEqual(sent, ["POST /youtube/file"] * 2 + ["POST /youtube/post"])
            done = repo.posts(draft["id"])[0]
            self.assertEqual(done["published_url"], "https://youtu.be/abcdefghijk")
            learned = self.ok(self.web.get("/api/captions"))["items"][0]
            self.assertEqual((learned["source"], learned["text"], bool(learned["before"])), ("corrected", "Luto ni Nanay ngayong gabi", True))
            twin = repo.create_project("x", "x", "repurpose", OPTIONS, workflow_engine.FLOWS["repurpose"], paused=True)
            repo.queue_post(twin, "youtube", {**done["metadata"], "sha": ""})
            repo.update("projects", twin, status="completed")
            again = next(q for q in repo.posts() if q["project_id"] == twin)
            self.assertIs(go(again).json()["twin"], True)
            soon = "2099-01-01T00:00:00Z"
            self.assertEqual(self.ok(go(other, scheduled_at=soon))["status"], "scheduled")
            self.ok(self.web.post(f"/api/publishing/{other['id']}/unschedule", headers={"x-office-key": "a" * 64}))
            self.assertEqual((sent[-1], repo.posts(other["id"])[0]["status"]), ("DELETE /later/7", "draft"))
            # Real numbers only
            row = {"id": "abcdefghijk", "title": "Ulam", "at": "2026-12-01", "url": "https://youtu.be/abcdefghijk", "views": 200, "likes": 10, "comments": None, "shares": None, "minutes": None, "kept": None, "followers": None}
            social_media._call = lambda key, method, path, **m: {"videos": [row], "followers": 50} if path.endswith("stats") else {"youtube": "connected", "tiktok": "off"}
            n = self.ok(self.web.post("/api/performance/refresh", json={}, headers={"x-office-key": "a" * 64}))
            self.assertEqual((n["posts"][0]["engagement"], n["posts"][0]["shares"], n["accounts"][0]["followers"]), (5.0, None, 50))
            self.ok(self.web.post("/api/performance/advice"))
            self.assertIn("200 views, 10 likes, 5 % engagement", self.brain.asked[-1][1])
        finally:
            social_media._call, social_media.time.sleep = old, nap
        # The same video again is put aside, not made twice
        (box / "copy.mov").write_bytes(original)
        end = time.time() + 20
        while (box / "copy.mov").exists() and time.time() < end:
            time.sleep(0.05)
        self.assertTrue((box / "Already used" / "copy.mov").exists())
        self.assertEqual(len(self.ok(self.web.get("/api/automation"))["videos"]), 1)
        self.ok(self.web.delete("/api/folders/1"))
        # From the browser: into a project that exists, and pause, resume, restart
        self.ok(self.web.post(f"/api/projects/{pid}/footage?name=dagdag.mov", content=original))
        self.assertEqual(self.web.post("/api/drop?name=x.exe&language=en&platforms=youtube", content=b"x").status_code, 415)
        self.assertEqual(self.web.post("/api/drop?name=x.mov&language=en&platforms=youtube", content=original).status_code, 409)
        self.ok(self.web.post(f"/api/projects/{pid}/words", json={"words": "Bagong salita"}))
        self.ok(self.web.post(f"/api/projects/{pid}/pause"))
        end = time.time() + 20
        while any(t["status"] == "in_progress" for t in repo.tasks(pid)) and time.time() < end:
            time.sleep(0.05)
        time.sleep(0.2)
        still = [t["status"] for t in repo.tasks(pid)]
        time.sleep(0.4)
        self.assertEqual([t["status"] for t in repo.tasks(pid)], still)
        self.ok(self.web.post(f"/api/projects/{pid}/resume"))
        self.wait(pid, "wrap", "waiting_approval", seconds=60)
        self.assertEqual(repo.posts(draft["id"])[0]["published_url"], "https://youtu.be/abcdefghijk", "a new round never touches what is posted")
        self.ok(self.web.post(f"/api/projects/{pid}/restart"))
        self.ok(self.web.post(f"/api/projects/{pid}/cancel"))

    def test_5_doors(self):
        f = "/api/projects"
        self.assertEqual(TestClient(main.app, base_url=self.web.base_url).get(f).status_code, 401)
        self.assertEqual(self.web.get(f, headers={"host": "evil.example"}).status_code, 403)
        self.assertEqual(self.web.post(f"{f}/1/cancel", headers={"origin": "https://evil.example"}).status_code, 403)
        for p in ("access.key", "ai_office.db", "../.env", "%2e%2e/%2e%2e/.env", "exports/..%2f..%2faccess.key"):
            self.assertIn(self.web.get(f"/api/files/{p}").status_code, (403, 404), p)
        self.assertEqual(self.web.post(f, json={"description": "x", **OPTIONS}).status_code, 422)
        self.assertRaises(files.Refused, files.place, "fluppy", 1, "scripts", "a.txt")
        self.assertRaises(files.Refused, files.place, "sachi", 1, "../x", "a.txt")
        page = self.web.get("/").text
        self.assertIn("office-backend", page)
        seen = page + json.dumps(self.ok(self.web.get("/api/office")))
        self.assertNotIn(security.key(), seen)
        self.assertNotIn('"test"', seen)
        self.assertEqual(self.web.put("/api/settings", json={"provider": "claude", "model": "a b", "project_budget_usd": 1}).status_code, 422)

    def test_7_claude_over_the_wire(self):
        """The real SDK against a server that answers like Claude: a search, a pause, then the answer."""
        got = []
        use = {"input_tokens": 1000, "output_tokens": 0}
        search = {"type": "web_search_tool_result", "tool_use_id": "s", "content": [{"type": "web_search_result", "url": "https://example.org/a", "title": "A", "encrypted_content": "x", "page_age": None}]}

        class Claude(http.server.BaseHTTPRequestHandler):
            def log_message(self, *_):
                pass

            def do_POST(self):
                got.append(json.loads(self.rfile.read(int(self.headers["content-length"]))))
                first = len(got) == 1
                self.send_response(200)
                self.send_header("content-type", "text/event-stream")
                self.end_headers()
                block = search if first else {"type": "text", "text": ""}
                for e in [{"type": "message_start", "message": {"id": "m", "type": "message", "role": "assistant", "model": "claude-opus-5-5", "content": [], "stop_reason": None, "stop_sequence": None, "usage": use}},
                          {"type": "content_block_start", "index": 0, "content_block": block}, *([] if first else [{"type": "content_block_delta", "index": 0, "delta": {"type": "text_delta", "text": '{"a":"ok"}'}}]), {"type": "content_block_stop", "index": 0},
                          {"type": "message_delta", "delta": {"stop_reason": "pause_turn" if first else "end_turn", "stop_sequence": None}, "usage": {"output_tokens": 100, "server_tool_use": {"web_search_requests": 1 if first else 0, "web_fetch_requests": 0}}}, {"type": "message_stop"}]:
                    self.wfile.write(f"event: {e['type']}\ndata: {json.dumps(e)}\n\n".encode())

        s = http.server.HTTPServer(("127.0.0.1", 0), Claude)
        threading.Thread(target=s.serve_forever, daemon=True).start()
        os.environ["ANTHROPIC_BASE_URL"] = f"http://127.0.0.1:{s.server_port}"
        provider_manager.PROVIDERS["claude"] = claude_provider
        try:
            r = provider_manager.ask(repo.employee("nofie"), "You are Nofie.", "Go", schema=obj(a=STR), web_search=True, images=(picture(),))
        finally:
            provider_manager.PROVIDERS["claude"] = self.brain
            del os.environ["ANTHROPIC_BASE_URL"]
            s.shutdown()
            s.server_close()
        self.assertEqual((r.data, r.sources, r.input_tokens, r.output_tokens), ({"a": "ok"}, [{"title": "A", "url": "https://example.org/a"}], 2000, 200))
        self.assertAlmostEqual(r.cost, 2000 * 4e-6 + 200 * 20e-6 + 0.01)
        self.assertEqual((got[0]["model"], got[0]["tools"][0]["name"], got[0]["output_config"]), ("claude-opus-5-5", "web_search", {"effort": "medium"}))
        self.assertEqual([m["role"] for m in got[1]["messages"]], ["user", "assistant"])
        self.assertEqual([(c["type"], c.get("source", {}).get("media_type")) for c in got[0]["messages"][0]["content"]], [("image", "image/jpeg"), ("text", None)])

    def test_8_free_sources(self):
        wiki = {"query": {"pages": [{"title": "Mayon", "fullurl": "https://en.wikipedia.org/wiki/Mayon", "extract": "A volcano."}, {"title": "Empty", "fullurl": "https://en.wikipedia.org/wiki/E"}]}}
        photo = {"id": "6f1a2b3c-0000-4000-8000-000000000001", "title": "Mayon", "creator": "Ana", "license": "by", "license_version": "4.0", "foreign_landing_url": "https://example.org"}
        asked = []
        web_search.web.get, old = lambda url, params=None, **k: asked.append((url, params)) or json.dumps({"results": [photo, {"id": "../x", "license": "by"}]} if "openverse" in url else wiki).encode(), web_search.web.get
        try:
            self.assertEqual(web_search.search(["Mayon"], "tl"), [{"title": "Mayon", "url": "https://en.wikipedia.org/wiki/Mayon", "text": "A volcano."}])
            self.assertTrue(asked[1][0].startswith("https://tl."))
            self.assertEqual([(p["author"], p["license"]) for p in FIND("Mayon")], [("Ana", "CC BY 4.0")])
            self.assertEqual(asked[-1][1]["license_type"], "commercial,modification")
        finally:
            web_search.web.get = old

    def test_6_budget_brains_and_backup(self):
        pid = repo.create_project("b", "b", "documentary", OPTIONS, workflow_engine.FLOWS["documentary"])
        repo.cancel(pid)
        repo.add_usage("sachi", pid, "claude", "m", 1, 1, SETTINGS["project_budget_usd"])
        with self.assertRaisesRegex(BrainError, "limit"):
            provider_manager.ask(repo.employee("sachi"), "", "", project_id=pid)
        self.assertEqual(read_json('Sure! {"x":1} ```json\n{"a":"ok"}```', obj(a=STR)), {"a": "ok"})
        self.assertRaises(BusyError, read_json, "none", obj(a=STR))
        r = type("R", (), {"status_code": 429})
        compatible_provider.httpx.post, old = lambda *a, **k: r, compatible_provider.httpx.post
        try:
            self.assertRaises(BusyError, compatible_provider.ALL["openrouter"].ask, "m", "s", "p", None, False, "low")
            r.status_code = 401
            self.assertRaises(BrainError, compatible_provider.ALL["openrouter"].ask, "m", "s", "p", None, False, "low")
        finally:
            compatible_provider.httpx.post = old
        name = self.ok(self.web.post("/api/backup"))["file"]
        with sqlite3.connect(FILE.parent / "backups" / name) as c:
            self.assertEqual(c.execute("PRAGMA integrity_check").fetchone()[0], "ok")
            self.assertGreater(c.execute("SELECT count(*) FROM projects").fetchone()[0], 0)
        # Whoever may cover for somebody can also save that kind of work
        saves = {"manage": {"exports"}, "research": {"research"}, "verify": {"research"}, "write": {"scripts"}, "direct": {"projects"}, "design": {"images", "thumbnails"}, "sound": {"audio"}, "edit": {"videos", "exports"}, "publish": {"publishing_queue"}, "analyse": {"exports"}}
        for skill, folders in saves.items():
            for id in able(skill):
                self.assertLessEqual(folders, set(AGENTS[id].folders), f"{id}: {skill}")


if __name__ == "__main__":
    if sys.argv[1:2] == ["serve"]:  # for tests/backend.mjs: the real server with the same made-up answers
        brain, slow = pretend(), Brain.ask
        Brain.ask = lambda *a, **k: time.sleep(0.4) or slow(*a, **k)
        SETTINGS["port"] = port = int((sys.argv[2:] or [8799])[0])
        print(security.key(), flush=True)
        main.uvicorn.run(main.app, host="127.0.0.1", port=port, log_config=None)
    else:
        unittest.main()
