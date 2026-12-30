// Mga 3D model (GLB) na nagagamit ni Bruno: kasama sa app, at ang mga idinagdag ng user mula sa phone.
const by = (title, author, slug, license = 'CC BY 4.0') => ({ title, author, license, source: 'Sketchfab', link: `https://sketchfab.com/3d-models/${slug}` });
// size: haba sa metro sa mundo ng video (1.35 m ang mga tauhan).
export const MODELS = {
  jeepney: { name: 'Jeepney', words: /\b(jeepneys?|dyip)\b/i }, // iginuguhit ng engine, walang file
  tuktuk: { name: 'Tuktuk', file: 'tuktuk', size: 2.4, words: /\b(tuk-?tuks?|tricycles?|traysikel|rickshaws?|pasahero)\b/i, credit: by('Low Poly Autorickshaw aka TukTuk', 'Nirmal.Justin', 'low-poly-autorickshaw-aka-tuktuk-c7c87455ad014b3f9fc8c9fb2d164a61') },
  scooter: { name: 'Delivery scooter', file: 'click', size: 1.75, words: /\b(scooters?|deliver\w*|riders?|food panda|grab)\b/i, credit: by('Honda click 110', 'tkkjee', 'honda-click-110-64dc76a417b44033ac9b43e3ed4f41fc') },
  truck: { name: 'Flatbed truck', file: 'flatbed', size: 6.6, words: /\b(trucks?|trak|cargo|haul\w*|construction)\b/i, credit: by('Flatbed Trailer Truck', 'doty_aecom', 'flatbed-trailer-truck-866df18f7d3c462ca520d09b99535f79') },
  ae86: { name: 'AE86 race car', file: 'ae86', size: 3.7, words: /\b(rac(?:e|es|ing|er)|karera|drift\w*|toyota)\b/i, credit: by('Toyota AE86', 'metalmorag', 'toyota-ae86-da84f6e22f20486a91b7a012556d80f6') },
  motorcycle: { name: 'Classic motorcycle', file: 'classic', size: 1.95, words: /\b(motorcycles?|motor|motorsiklo|bikes?)\b/i, credit: by('motorcycle', 'Chenchanchong', 'motorcycle-d3077af5fcf8464c884c6c1d611ff69b') },
  car: { name: 'Sedan car', file: 'sedan', size: 4, words: /\b(cars?|kotse|taxi|sedan|driver|expressway)\b/i, credit: by('Generic Sedan Car', 'Márcio Meireles', 'generic-sedan-car-58c33766470d46e7b2aed542650494e5') },
};
const BUILT_IN = Object.keys(MODELS);
export const isMine = (id) => !BUILT_IN.includes(id);
export const MAX_GLB = 40e6;

/** Pinapalitan ang mga model ng user. Sila ang inuuna kapag tugma ang pangalan sa kuwento. */
export function setMine(list) {
  for (const id of Object.keys(MODELS)) if (isMine(id)) delete MODELS[id];
  for (const m of list) {
    const words = (m.name.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) || []).filter((w) => !/^(the|and|low|poly|model|free|final|glb|new)$/.test(w) && !/^\d+$/.test(w));
    MODELS[m.id] = { ...m, words: words.length ? new RegExp(`(?<![\\p{L}\\p{N}])(${words.join('|')})(?![\\p{L}\\p{N}])`, 'iu') : /$^/ };
  }
}
export const modelFor = (text) => [...Object.keys(MODELS).filter(isMine), ...BUILT_IN].find((id) => MODELS[id].words.test(text));

/** Binabasa ang ulo ng GLB: kung totoo itong GLB, kung kaya ng app, at kung sino ang gumawa. */
export async function readGLB(file) {
  if (file.size > MAX_GLB) throw new Error(`${file.name} is over 40 MB. Use a lighter version.`);
  const head = new DataView(await file.slice(0, 20).arrayBuffer());
  if (head.byteLength < 20 || head.getUint32(0, true) !== 0x46546c67 || head.getUint32(4, true) !== 2) throw new Error(`${file.name} isn't a GLB file (glTF 2.0).`);
  let json;
  try { json = JSON.parse(await file.slice(20, 20 + head.getUint32(12, true)).text()); } catch { throw new Error(`${file.name} is damaged.`); }
  const packed = (json.extensionsRequired || []).find((x) => /draco|meshopt|basisu/i.test(x));
  if (packed) throw new Error(`${file.name} is compressed (${packed}). Export it again without compression.`);
  const x = { ...json.asset?.extras };
  return {
    name: String(x.title || file.name.replace(/\.glb$/i, '').replace(/[_-]+/g, ' ')).trim().slice(0, 40) || '3D model',
    credit: x.author || json.asset?.copyright ? { title: x.title || file.name, author: x.author || json.asset.copyright, license: x.license || 'licence not stated', source: x.source ? 'Sketchfab' : 'GLB', link: x.source || '' } : null,
  };
}
