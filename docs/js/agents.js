// Ang limang empleyado at ang daloy ng trabaho nila.
import { HOME } from './account.js';
import { ask, canSearch, explain, keyOf } from './ai.js';
import { offlinePack, offlineScript, parseCommand, readSeconds, suggestStyle } from './brain.js';
import { ACTS, CAMERAS, CAST, cleanShot, direct, EFFECTS, MOODS, SETS, SKIES } from './director.js';
import { articleImages, download, searchMedia, wikiFacts } from './media.js';
import { finishFor } from './finish.js';
import { MODELS, modelsIn } from './models.js';
import { STYLES } from './styles.js';

export const AGENTS = {
  sachi: { name: 'Sachi', role: 'Manager', starter: 'Make a video about ' },
  nofie: { name: 'Nofie', role: 'Research Specialist', starter: 'Research ' },
  cloud: { name: 'Cloud', role: 'Script Writer', starter: 'Edit the script: ' },
  bruno: { name: 'Bruno', role: 'Video Production Director', starter: 'Find videos and images of ' },
  oreo: { name: 'Oreo', role: 'Marketing & Publishing Specialist', starter: 'Write captions and hashtags for the video' },
};

const HOUSE = 'You are part of AI Office, a five-person team that makes short vertical videos. Write in clear, natural English, even when the user speaks Tagalog or Taglish, unless they ask for another language. Never make up facts, quotes or numbers.';
const obj = (properties) => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false });
const str = { type: 'string' };
const SCENES = obj({
  title: str,
  scenes: { type: 'array', items: obj({ narration: str, caption: str, query: str }) },
});
const ROUTE = obj({
  reply: str,
  action: { type: 'string', enum: ['chat', 'make_video', 'research', 'find_media', 'edit_script', 'scene_media', 'publish', 'preview', 'export', 'studio', 'stop'] },
  topic: str,
  scene: { type: 'integer' },
});
const PACK = obj({ titles: { type: 'array', items: str }, description: str, hashtags: { type: 'array', items: str }, tip: str });
const oneOf = (map, ...more) => ({ type: 'string', enum: [...Object.keys(map), ...more] });
const boardSchema = () => obj({ shots: { type: 'array', items: obj({
  set: oneOf(SETS), sky: oneOf(SKIES), cast: { type: 'array', items: obj({ who: oneOf(CAST), act: oneOf(ACTS), mood: oneOf(MOODS) }) },
  vehicle: oneOf(MODELS, 'none'), effect: oneOf(EFFECTS), camera: oneOf(CAMERAS), board: { type: 'boolean' },
}) } });
const CARTOON = ['midcentury-toon', 'rubber-hose', 'cel-anime-80s', 'scifi-toon', 'crayon-book', 'paper-popup'];
const styleSchema = (ids) => obj({ style: { type: 'string', enum: ids } });

/** Pinapatakbo gamit ang AI kung may key; kapag pumalya, sasabihin ang dahilan at lilipat sa libreng paraan. */
async function smart(cfg, say, agent, withAI, free) {
  if (!keyOf(cfg)) return free();
  try { return await withAI(); } catch (e) {
    if (cfg.signal?.aborted) throw e;
    say(agent, `${await explain(e)} I'll use the free method for now.`, 'warn');
    return free();
  }
}

/** Sachi: iniintindi ang sinabi ng user. */
export async function route(cfg, text, history, project, say) {
  const free = () => ({ reply: '', ...parseCommand(text) });
  if (parseCommand(text).action === 'stop') return free();
  return smart(cfg, say, 'sachi', async () => {
    const state = project ? `Open project: “${project.title}”. Scenes: ${project.scenes.map((s, i) => `${i + 1}. ${s.caption}`).join(' | ')}` : 'No project yet.';
    const { data } = await ask(cfg, {
      effort: 'low', schema: ROUTE, signal: cfg.signal,
      system: `${HOUSE} You are Sachi, the Manager. Your "reply" is read aloud, so keep it to one or two short sentences with no markdown.
Choose the "action":
make_video: they gave a topic or title for a new video. research: they only want information. find_media: they only want images or videos. edit_script: change the current script, or add or remove a vehicle (put the instruction in topic). scene_media: replace one scene's visual (scene = number, topic = the replacement). publish: captions, hashtags or posting. preview: play the video. export: save the video. studio: Blender, Three.js, Pinoy Animated Shorts or Lemo-Opuscar. stop: cancel the current work. chat: anything else, answered in reply.
"topic" is the clean subject without the command verb. "scene" is 0 if none was mentioned. Messages come from speech-to-text, so correct obvious mishearings. ${state}`,
      messages: [...history, { role: 'user', content: text }],
    });
    return data;
  }, free);
}

export async function research(cfg, topic, say) {
  say('nofie', `Looking up facts about ${topic}…`, 'work');
  const wiki = async () => {
    const w = await wikiFacts(topic, cfg.signal);
    return { title: w.title, text: w.text, sources: [{ title: `Wikipedia: ${w.title}`, url: w.url }], query: w.english || w.title, article: w.english ? { lang: 'en', title: w.english } : { lang: w.lang, title: w.title } };
  };
  // Walang web search ang mga libreng modelo, kaya Wikipedia ang source para walang imbentong facts.
  const withAI = async () => {
    const r = await ask(cfg, {
      webSearch: true, signal: cfg.signal,
      system: `${HOUSE} You are Nofie, the Research Specialist. Search the web and give the 6 to 8 most interesting verified facts, one or two sentences each, plain text, one fact per line. No intro. Say so when something is disputed.`,
      messages: [{ role: 'user', content: `Topic: ${topic}` }],
    });
    return { title: topic, text: r.text, sources: r.sources, query: topic };
  };
  // Sa claude.ai, walang ibang site na maaabot ang page, kaya walang Wikipedia na babagsakan.
  const out = HOME ? await withAI() : canSearch(cfg) ? await smart(cfg, say, 'nofie', withAI, wiki) : await wiki();
  say('nofie', out.sources.length ? `Research is done. Sources: ${out.sources.length}.` : 'Research is done, but no sources came back. Please double-check the facts.', 'done', { sources: out.sources });
  return out;
}

const SCRIPT_RULES = 'Write 6 to 8 scenes, 40 to 60 seconds in total. The first scene is an immediate hook; the last is the payoff and a short call to action. "narration": 1 or 2 spoken sentences. "caption": up to 8 words shown on screen. "query": 2 to 4 English words to search for stock photos or videos, a concrete thing or place a camera can see.';
const toScenes = (list) => list.map((s) => ({ ...s, seconds: readSeconds(s.narration) }));

async function script(cfg, topic, facts, say) {
  say('cloud', 'Writing the script…', 'work');
  const out = await smart(cfg, say, 'cloud', async () => {
    const { data } = await ask(cfg, {
      schema: SCENES, signal: cfg.signal,
      system: `${HOUSE} You are Cloud, the Script Writer. ${SCRIPT_RULES} Use only the facts in the research.`,
      messages: [{ role: 'user', content: `Topic: ${topic}\n\nNofie's research:\n${facts.text}` }],
    });
    if (!data.scenes.length) throw new Error('The script came back empty.');
    return { title: data.title, scenes: toScenes(data.scenes) };
  }, () => ({ title: facts.title, scenes: offlineScript(facts.title, facts.text).map((s) => ({ ...s, query: facts.query })) }));
  say('cloud', `The script is done: “${out.title}”, ${out.scenes.length} scenes.`, 'done');
  return out;
}

export async function editScript(cfg, project, note, say) {
  if (!keyOf(cfg)) throw new Error('I need an AI key to rewrite the script (Settings lists free ones). You can also edit it yourself in the Video tab.');
  say('cloud', 'Rewriting the script…', 'work');
  const old = project.scenes.map(({ narration, caption, query }) => ({ narration, caption, query }));
  const { data } = await ask(cfg, {
    schema: SCENES, signal: cfg.signal,
    system: `${HOUSE} You are Cloud, the Script Writer. Change the script as instructed. ${SCRIPT_RULES} Keep the query of a scene exactly the same when its visual doesn't need to change.`,
    messages: [{ role: 'user', content: `Script: ${JSON.stringify({ title: project.title, scenes: old })}\n\nInstruction: ${note}` }],
  });
  if (!data.scenes.length) throw new Error('The new script came back empty. Nothing was changed.');
  const pool = [...project.scenes];
  const scenes = toScenes(data.scenes).map((s) => {
    const same = pool.find((o) => o.narration === s.narration);
    const vis = same || pool.find((o) => o.query === s.query);
    if (vis) pool.splice(pool.indexOf(vis), 1);
    return { ...s, shot: vis?.shot, media: vis?.media || null, trim: vis?.trim || 0, ...(same && { voice: same.voice, seconds: same.seconds }) };
  });
  say('cloud', 'The script is updated.', 'done');
  return { title: data.title, scenes };
}

/** Bruno: storyboard ng 2D animation. Kung walang AI, ang libreng director ang pumipili. */
export async function storyboard(cfg, project, say) {
  say('bruno', 'Drawing the storyboard…', 'work');
  const { title, scenes } = project;
  const plan = direct(title, scenes, project.wish);
  const shots = await smart(cfg, say, 'bruno', async () => {
    const names = (map) => Object.entries(map).map(([k, v]) => `${k} (${v.name || v})`).join(', ');
    const { data } = await ask(cfg, {
      schema: boardSchema(), loose: true, signal: cfg.signal,
      system: `${HOUSE} You are Bruno, the Video Production Director. Storyboard an animated short: flat 2D cartoon characters in a colourful 3D world. Return exactly one shot per scene, in order.
Pick what the narration actually shows. Keep one main character, listed first in cast, through the whole story; use 1 to 3 characters per shot, never the same one twice. Change the place or sky when the story moves. Act and mood must fit the words.
set: ${names(SETS)}. sky: ${names(SKIES)}. who: ${names(CAST)}. act: ${names(ACTS)}. mood: ${names(MOODS)}. vehicle (a 3D model beside the characters; use one only when the title or that scene's narration calls for it, otherwise none): ${names(MODELS)}, none. effect: ${names(EFFECTS)}. camera: ${names(CAMERAS)}. board: true only when a real photo of the subject helps, in at most half of the scenes.`,
      messages: [{ role: 'user', content: `${title}${project.wish ? `\nThe user asked: ${project.wish}` : ''}\n${scenes.map((s, i) => `${i + 1}. ${s.narration}`).join('\n')}` }],
    });
    if (!Array.isArray(data?.shots) || !data.shots.length) throw new Error('The storyboard came back empty.');
    return data.shots;
  }, () => plan);
  scenes.forEach((s, i) => { s.shot = cleanShot(shots[i], plan[i]); });
  // Kapag ang user mismo ang humingi ng sasakyan, dapat lumabas ito kahit nakaligtaan ng AI.
  for (const id of modelsIn(`${project.wish || ''}; ${title}`)) {
    if (!scenes.some((s) => s.shot.vehicle === id)) scenes.forEach((s, i) => { if (plan[i].vehicle === id && s.shot.vehicle === 'none') s.shot.vehicle = id; });
  }
}
/** Mga scene na dapat may larawan o clip; sa 2D, yaong may picture board lang. */
export const needsMedia = (project, s) => !HOME && !s.media && Boolean(s.query) && (project.format !== '2d' || s.shot?.board);

/** Bruno: isang visual bawat scene; hindi inuulit hangga't may iba. */
export async function visuals(cfg, project, say, { onScene, facts, only } = {}) {
  const flat = project.format === '2d';
  if (HOME) { say('bruno', flat ? 'The animation is ready.' : "I can't download from the web on claude.ai. Upload your own clips in the Media tab.", flat ? 'done' : 'warn'); return; }
  const scenes = (only || project.scenes).filter((s) => needsMedia(project, s));
  const cache = new Map();
  // Inuuna ang mga larawan ng artikulo sa mga scene na ang paksa mismo ang query.
  const lead = facts?.article ? await articleImages(facts.article, cfg.signal).catch((e) => { if (cfg.signal?.aborted) throw e; return []; }) : [];
  const used = new Set(project.scenes.map((s) => s.media?.id).filter(Boolean));
  const problems = new Set();
  let missing = 0;
  for (const [i, s] of scenes.entries()) {
    say('bruno', `Getting a ${flat ? 'picture' : 'visual'} ${i + 1} of ${scenes.length}…`, 'work');
    if (!cache.has(s.query)) {
      const r = await searchMedia(s.query, { pexelsKey: cfg.pexelsKey, portrait: cfg.portrait, signal: cfg.signal });
      r.errors.forEach((e) => problems.add(e));
      cache.set(s.query, s.query === facts?.query ? [...lead, ...r.items] : r.items);
    }
    const fresh = cache.get(s.query).filter((m) => !used.has(m.id));
    // Salitan ang video at larawan.
    const want = flat || i % 2 ? 'image' : 'video';
    const order = lead.length && s.query === facts.query ? fresh : [...fresh.filter((m) => m.kind === want), ...fresh.filter((m) => m.kind !== want)];
    for (const item of order.slice(0, 4)) {
      used.add(item.id);
      try { s.media = await download(item, cfg.signal); break; } catch (e) {
        if (cfg.signal?.aborted) throw e;
        problems.add(`${item.source}: ${e.message}`);
      }
    }
    if (!s.media) missing++;
    onScene?.(i);
  }
  if (flat) say('bruno', missing ? `The animation is ready. I found no picture for ${missing} ${missing > 1 ? 'scenes' : 'scene'}, so the characters carry ${missing > 1 ? 'those' : 'that'}.` : 'The animation is ready.', 'done');
  else if (missing) say('bruno', `Scenes without a visual: ${missing}. ${[...problems].slice(0, 2).join('; ') || 'No matching results'}. Pick one in the Media tab or upload from your phone.`, 'warn');
  else say('bruno', 'All visuals are in and the video is edited.', 'done');
}

async function pickStyle(cfg, project, say) {
  const flat = project.format === '2d';
  const list = STYLES.filter(([id]) => !flat || CARTOON.includes(id));
  const free = () => (flat ? finishFor(`${project.wish || ''} ${project.title}`) : suggestStyle(project.title));
  if (!canSearch(cfg)) return free(); // tinitipid ang libreng limit
  return smart(cfg, say, 'bruno', async () => (await ask(cfg, {
    effort: 'low', schema: styleSchema(list.map(([id]) => id)), signal: cfg.signal,
    system: `${HOUSE} You are Bruno, the Video Production Director. Pick the Lemo-Opuscar style that fits the story best: ${list.map(([id, n]) => `${id} (${n})`).join(', ')}.${flat ? ' It sets the colours, texture and scene changes. rubber-hose is black and white, so use it only when the user asks for that.' : ''}`,
    messages: [{ role: 'user', content: `${project.title}\n${project.scenes.map((s) => s.narration).join('\n')}` }],
  })).data.style, free);
}

export async function marketing(cfg, project, say) {
  say('oreo', 'Preparing the title, caption and hashtags…', 'work');
  const pack = await smart(cfg, say, 'oreo', async () => (await ask(cfg, {
    schema: PACK, signal: cfg.signal,
    system: `${HOUSE} You are Oreo, the Marketing & Publishing Specialist. Give 3 titles (up to 60 characters, no misleading clickbait), one description ending with a question, 5 to 8 hashtags with #, and one concrete posting tip. No made-up statistics.`,
    messages: [{ role: 'user', content: `${project.title}\n${project.scenes.map((s) => s.narration).join('\n')}` }],
  })).data, () => offlinePack(project.title));
  say('oreo', 'The publishing pack is ready.', 'done');
  return pack;
}

export async function produce(cfg, topic, say, onProject, wish = '') {
  const facts = await research(cfg, topic, say);
  const { title, scenes } = await script(cfg, topic, facts, say);
  const project = {
    title, wish: modelsIn(wish).length ? wish : '', format: cfg.format, ratio: '9:16', look: cfg.format === '2d' ? 'auto' : 'natural', sources: facts.sources, music: null, musicVolume: 0.25, pack: null, style: 'caption-news',
    scenes: scenes.map((s) => ({ ...s, media: null, voice: null, trim: 0 })),
  };
  if (project.format === '2d') await storyboard(cfg, project, say);
  onProject(project);
  await visuals({ ...cfg, portrait: true }, project, say, { onScene: () => onProject(project), facts });
  project.style = await pickStyle(cfg, project, say);
  project.pack = await marketing(cfg, project, say);
  onProject(project);
  return project;
}
