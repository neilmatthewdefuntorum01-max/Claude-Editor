// Ang limang empleyado at ang daloy ng trabaho nila.
import { ask, explain } from './claude.js';
import { offlinePack, offlineScript, parseCommand, readSeconds, suggestStyle } from './brain.js';
import { articleImages, download, searchMedia, wikiFacts } from './media.js';
import { STYLES } from './styles.js';

export const AGENTS = {
  sachi: { name: 'Sachi', role: 'Manager', starter: 'Gawa ka ng video tungkol sa ' },
  nofie: { name: 'Nofie', role: 'Research Specialist', starter: 'I-research mo ang ' },
  cloud: { name: 'Cloud', role: 'Script Writer', starter: 'Baguhin mo ang script: ' },
  bruno: { name: 'Bruno', role: 'Video Production Director', starter: 'Hanapan mo ako ng video at image ng ' },
  oreo: { name: 'Oreo', role: 'Marketing & Publishing Specialist', starter: 'Gawan mo ng caption at hashtags ang video' },
};

const HOUSE = 'Bahagi ka ng AI Office, isang limang-kataong team na gumagawa ng maiikling vertical na video para sa mga Pilipino. Natural na Taglish ang gamit, maliban kung ibang wika ang ginamit ng user. Huwag mag-imbento ng facts, quotes o numero.';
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
const STYLE = obj({ style: { type: 'string', enum: STYLES.map(([id]) => id) } });

const claude = (cfg, opts) => ask({ key: cfg.claudeKey, model: cfg.model, ...opts });

/** Pinapatakbo gamit si Claude kung may key; kapag pumalya, sasabihin ang dahilan at lilipat sa libreng paraan. */
async function smart(cfg, say, agent, withClaude, free) {
  if (!cfg.claudeKey) return free();
  try { return await withClaude(); } catch (e) {
    if (cfg.signal?.aborted) throw e;
    say(agent, `${await explain(e)} Libreng paraan muna ang gagamitin ko.`, 'warn');
    return free();
  }
}

/** Sachi: iniintindi ang sinabi ng user. */
export async function route(cfg, text, history, project, say) {
  const free = () => ({ reply: '', ...parseCommand(text) });
  if (parseCommand(text).action === 'stop') return free();
  return smart(cfg, say, 'sachi', async () => {
    const state = project ? `May bukas na project: “${project.title}”. Mga scene: ${project.scenes.map((s, i) => `${i + 1}. ${s.caption}`).join(' | ')}` : 'Wala pang project.';
    const { data } = await claude(cfg, {
      effort: 'low', schema: ROUTE, signal: cfg.signal,
      system: `${HOUSE} Ikaw si Sachi, ang Manager. Binibigkas nang malakas ang "reply" mo, kaya isa o dalawang maikling pangungusap lang, walang markdown.
Piliin ang "action":
make_video: nagbigay ng paksa o title para sa bagong video. research: impormasyon lang ang gusto. find_media: larawan o video lang ang ipinapahanap. edit_script: babaguhin ang kasalukuyang script (ilagay ang bilin sa topic). scene_media: papalitan ang visual ng isang scene (scene = numero, topic = ano ang ipapalit). publish: captions, hashtags o pag-post. preview: ipe-play ang video. export: ise-save ang video. studio: Blender, 3D o Lemo-Opuscar. stop: ititigil ang ginagawa. chat: iba pa, at sagutin sa reply.
"topic" ang malinis na paksa na walang pandiwa ng utos. "scene" ay 0 kung walang binanggit. Galing sa speech-to-text ang mensahe kaya itama ang halatang maling dinig. ${state}`,
      messages: [...history, { role: 'user', content: text }],
    });
    return data;
  }, free);
}

export async function research(cfg, topic, say) {
  say('nofie', `Hinahanap ko ang facts tungkol sa ${topic}…`, 'work');
  const out = await smart(cfg, say, 'nofie', async () => {
    const r = await claude(cfg, {
      webSearch: true, signal: cfg.signal,
      system: `${HOUSE} Ikaw si Nofie, Research Specialist. Mag-web search at ibigay ang 6 hanggang 8 pinaka-interesante at beripikadong facts, tig-isa o dalawang pangungusap, plain text, isang fact bawat linya. Walang intro. Sabihin kung may pinagtatalunan.`,
      messages: [{ role: 'user', content: `Paksa: ${topic}` }],
    });
    return { title: topic, text: r.text, sources: r.sources, query: topic };
  }, async () => {
    const w = await wikiFacts(topic, cfg.signal);
    return { title: w.title, text: w.text, sources: [{ title: `Wikipedia: ${w.title}`, url: w.url }], query: w.english || w.title, article: w.english ? { lang: 'en', title: w.english } : { lang: w.lang, title: w.title } };
  });
  say('nofie', out.sources.length ? `Tapos na ang research. ${out.sources.length} source ang nakuha ko.` : 'Tapos na ang research, pero walang source na naibalik. Paki-double check ang facts.', 'done', { sources: out.sources });
  return out;
}

const SCRIPT_RULES = 'Gumawa ng 6 hanggang 8 scene, 40 hanggang 60 segundo sa kabuuan. Ang unang scene ay hook na tumatama agad; ang huli ay payoff at maikling call to action. "narration": 1 o 2 pangungusap na binibigkas. "caption": hanggang 8 salitang lalabas sa screen. "query": 2 hanggang 4 na salitang English na panghanap ng stock photo o video, konkretong bagay o lugar na makikita ng camera.';
const toScenes = (list) => list.map((s) => ({ ...s, seconds: readSeconds(s.narration) }));

async function script(cfg, topic, facts, say) {
  say('cloud', 'Isinusulat ko na ang script…', 'work');
  const out = await smart(cfg, say, 'cloud', async () => {
    const { data } = await claude(cfg, {
      schema: SCENES, signal: cfg.signal,
      system: `${HOUSE} Ikaw si Cloud, Script Writer. ${SCRIPT_RULES} Gamitin lang ang facts sa research.`,
      messages: [{ role: 'user', content: `Paksa: ${topic}\n\nResearch ni Nofie:\n${facts.text}` }],
    });
    if (!data.scenes.length) throw new Error('Walang laman ang script.');
    return { title: data.title, scenes: toScenes(data.scenes) };
  }, () => ({ title: facts.title, scenes: offlineScript(facts.title, facts.text).map((s) => ({ ...s, query: facts.query })) }));
  say('cloud', `Tapos na ang script: “${out.title}”, ${out.scenes.length} scene.`, 'done');
  return out;
}

export async function editScript(cfg, project, note, say) {
  if (!cfg.claudeKey) throw new Error('Kailangan ko ng Claude API key (sa Settings) para baguhin ang script ayon sa bilin. Puwede mo ring i-edit mismo sa Video tab.');
  say('cloud', 'Binabago ko ang script…', 'work');
  const old = project.scenes.map(({ narration, caption, query }) => ({ narration, caption, query }));
  const { data } = await claude(cfg, {
    schema: SCENES, signal: cfg.signal,
    system: `${HOUSE} Ikaw si Cloud, Script Writer. Baguhin ang script ayon sa bilin. ${SCRIPT_RULES} Panatilihin nang eksakto ang query ng scene na hindi kailangang palitan ang visual.`,
    messages: [{ role: 'user', content: `Script: ${JSON.stringify({ title: project.title, scenes: old })}\n\nBilin: ${note}` }],
  });
  if (!data.scenes.length) throw new Error('Walang laman ang bagong script. Walang binago.');
  const pool = [...project.scenes];
  const scenes = toScenes(data.scenes).map((s) => {
    const same = pool.find((o) => o.narration === s.narration);
    const vis = same || pool.find((o) => o.query === s.query);
    if (vis) pool.splice(pool.indexOf(vis), 1);
    return { ...s, media: vis?.media || null, trim: vis?.trim || 0, ...(same && { voice: same.voice, seconds: same.seconds }) };
  });
  say('cloud', 'Nabago ko na ang script.', 'done');
  return { title: data.title, scenes };
}

/** Bruno: isang visual bawat scene; hindi inuulit hangga't may iba. */
export async function visuals(cfg, scenes, say, { onScene, facts } = {}) {
  const cache = new Map();
  // Walang Claude: iisa ang query ng lahat ng scene, kaya inuuna ang mga larawan ng artikulo.
  const lead = facts?.article ? await articleImages(facts.article, cfg.signal).catch((e) => { if (cfg.signal?.aborted) throw e; return []; }) : [];
  const used = new Set(scenes.map((s) => s.media?.id).filter(Boolean));
  const problems = new Set();
  let missing = 0;
  for (const [i, s] of scenes.entries()) {
    if (s.media) continue;
    say('bruno', `Kumukuha ng visual para sa scene ${i + 1} ng ${scenes.length}…`, 'work');
    if (!cache.has(s.query)) {
      const r = await searchMedia(s.query, { pexelsKey: cfg.pexelsKey, portrait: cfg.portrait, signal: cfg.signal });
      r.errors.forEach((e) => problems.add(e));
      cache.set(s.query, s.query === facts?.query ? [...lead, ...r.items] : r.items);
    }
    const fresh = cache.get(s.query).filter((m) => !used.has(m.id));
    // Salitan ang video at larawan.
    const want = i % 2 ? 'image' : 'video';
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
  if (missing) say('bruno', `${missing} scene ang walang visual. ${[...problems].slice(0, 2).join('; ') || 'Walang tugmang resulta'}. Pumili sa Media tab o mag-upload galing phone.`, 'warn');
  else say('bruno', 'Kumpleto na ang visuals at naka-edit na ang video.', 'done');
}

async function pickStyle(cfg, project, say) {
  return smart(cfg, say, 'bruno', async () => (await claude(cfg, {
    effort: 'low', schema: STYLE, signal: cfg.signal,
    system: `${HOUSE} Ikaw si Bruno, Video Production Director. Piliin ang estilo ng Lemo-Opuscar na pinakabagay sa kuwento: ${STYLES.map(([id, n]) => `${id} (${n})`).join(', ')}`,
    messages: [{ role: 'user', content: `${project.title}\n${project.scenes.map((s) => s.narration).join('\n')}` }],
  })).data.style, () => suggestStyle(project.title));
}

export async function marketing(cfg, project, say) {
  say('oreo', 'Inihahanda ko ang title, caption at hashtags…', 'work');
  const pack = await smart(cfg, say, 'oreo', async () => (await claude(cfg, {
    schema: PACK, signal: cfg.signal,
    system: `${HOUSE} Ikaw si Oreo, Marketing & Publishing Specialist. Magbigay ng 3 title (hanggang 60 character, hindi clickbait na mali), isang description na may tanong sa dulo, 5 hanggang 8 hashtag na may #, at isang konkretong tip sa pag-post. Huwag magbigay ng pekeng statistics.`,
    messages: [{ role: 'user', content: `${project.title}\n${project.scenes.map((s) => s.narration).join('\n')}` }],
  })).data, () => offlinePack(project.title));
  say('oreo', 'Handa na ang publishing pack.', 'done');
  return pack;
}

export async function produce(cfg, topic, say, onProject) {
  const facts = await research(cfg, topic, say);
  const { title, scenes } = await script(cfg, topic, facts, say);
  const project = {
    title, ratio: '9:16', look: 'natural', sources: facts.sources, music: null, musicVolume: 0.25, pack: null, style: 'caption-news',
    scenes: scenes.map((s) => ({ ...s, media: null, voice: null, trim: 0 })),
  };
  onProject(project);
  await visuals({ ...cfg, portrait: true }, project.scenes, say, { onScene: () => onProject(project), facts });
  project.style = await pickStyle(cfg, project, say);
  project.pack = await marketing(cfg, project, say);
  onProject(project);
  return project;
}
