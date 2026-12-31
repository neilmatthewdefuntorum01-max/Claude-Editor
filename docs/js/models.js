// Mga 3D model (GLB) ni Bruno. Walang listahan sa app: kinukuha lang ang file kapag kailangan ng kuwento o hiningi ng user.
import { HOME } from './account.js';
const by = (title, author, slug, license = 'CC BY 4.0') => ({ title, author, license, source: 'Sketchfab', link: `https://sketchfab.com/3d-models/${slug}` });
// size: haba sa metro sa mundo ng video (1.35 m ang mga tauhan).
export const MODELS = {
  // Mas tiyak muna: ang unang tumugma ang napipili.
  jeepney: { name: 'Jeepney', file: 'jeepney', size: 5.6, words: /\b(jeepneys?|jeeps?|dyip(?:ni)?)\b/i, credit: by('Jeepney', 'Maclin Macalindong', 'jeepney-0b8bcde5df19458da9fa5606989b1e7d') },
  supra: { name: 'Supra MK4', file: 'supra', size: 4.2, homeOnly: true, words: /\b((?:toyota )?supra)\b/i, credit: by('TOYOTA SUPRA MK4 (A80)', 'temich', 'toyota-supra-mk4-a80-61d402d6de904374bfe5a98907c85b1d', 'CC BY-NC 4.0') },
  zx6r: { name: 'ZX-6R sport bike', file: 'zx6r', size: 2, homeOnly: true, words: /\b(zx-?6r|kawasaki)\b/i, credit: by('Kawasaki ninja ZX-6R', 'valvetin', 'kawasaki-ninja-zx-6r-4af2b6840b8045a5af5e8df8a85f04fa') },
  r1m: { name: 'R1M sport bike', file: 'r1m', size: 2.05, words: /\b(r1m?|yamaha|kawasaki|zx-?6r|big ?bikes?|sports? ?bikes?|superbikes?)\b/i, credit: by('Yamaha R1M', 'shindedhirendra780', 'yamaha-r1m-cc5e33e96a6241afa88ec00cd6867b80') },
  trailer: { name: 'Trailer truck', file: 'mezz', size: 9, words: /\b(trailer trucks?|semi-?trucks?|18-?wheelers?|container (?:trucks?|vans?))\b/i, credit: by('Auto mezzanine deck trailer', '3D (scratchi)', 'auto-mezzanine-deck-trailer-6ca42681c69845caabe58ddda39ab348') },
  tuktuk: { name: 'Tuktuk', file: 'tuktuk', size: 2.4, words: /\b(tuk-?tuks?|tricycles?|traysikel|rickshaws?)\b/i, credit: by('Low Poly Autorickshaw aka TukTuk', 'Nirmal.Justin', 'low-poly-autorickshaw-aka-tuktuk-c7c87455ad014b3f9fc8c9fb2d164a61') },
  scooter: { name: 'Delivery scooter', file: 'click', size: 1.75, words: /\b(scooters?|delivery (?:riders?|m[ae]n|boys?)|food ?panda|honda click)\b/i, credit: by('Honda click 110', 'tkkjee', 'honda-click-110-64dc76a417b44033ac9b43e3ed4f41fc') },
  truck: { name: 'Flatbed truck', file: 'flatbed', size: 6.6, words: /\b(trucks?|trak|flatbeds?)\b/i, credit: by('Flatbed Trailer Truck', 'doty_aecom', 'flatbed-trailer-truck-866df18f7d3c462ca520d09b99535f79') },
  ae86: { name: 'AE86 race car', file: 'ae86', size: 3.7, words: /\b(rac(?:e|ing) ?cars?|car rac(?:e|es|ing)|drift(?:ing)? cars?|toyota|supra|ae86)\b/i, credit: by('Toyota AE86', 'metalmorag', 'toyota-ae86-da84f6e22f20486a91b7a012556d80f6') },
  motorcycle: { name: 'Classic motorcycle', file: 'classic', size: 1.95, words: /\b(motorcycles?|motorsiklo|motorbikes?)\b/i, credit: by('motorcycle', 'Chenchanchong', 'motorcycle-d3077af5fcf8464c884c6c1d611ff69b') },
  car: { name: 'Sedan car', file: 'sedan', size: 4, words: /\b(cars?|kotse|taxis?|sedans?)\b/i, credit: by('Generic Sedan Car', 'Márcio Meireles', 'generic-sedan-car-58c33766470d46e7b2aed542650494e5') },
};
// Ang mga eksaktong file na nasa claude.ai edition lang; sa phone, ang pinakamalapit na model ang pumapalit.
if (!HOME) for (const id of Object.keys(MODELS)) if (MODELS[id].homeOnly) delete MODELS[id];

/** Mga model na binanggit sa kuwento o sa utos ng user, ayon sa pagkakasunod; wala kung hindi kailangan. */
export function modelsIn(text) {
  const found = [];
  let rest = String(text || '');
  for (const [id, m] of Object.entries(MODELS)) {
    const at = rest.search(m.words);
    if (at < 0) continue;
    found.push([at, id]);
    rest = rest.replace(new RegExp(m.words, `${m.words.flags}g`), (w) => ' '.repeat(w.length)); // para hindi maging dalawa ang "trailer truck"
  }
  return found.sort((a, b) => a[0] - b[0]).map(([, id]) => id);
}

/** The user's own GLB: { name, blob }. It goes first, so a story with a car uses the user's car and not ours. */
export function ownModel(file) {
  const rest = { ...MODELS }; delete rest.mine; for (const id of Object.keys(MODELS)) delete MODELS[id];
  const name = file?.name.replace(/\.glb$/i, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim().slice(0, 40) || 'my model';
  Object.assign(MODELS, rest); const like = MODELS[modelsIn(name)[0]];
  if (file) { for (const id of Object.keys(MODELS)) delete MODELS[id]; Object.assign(MODELS, { mine: { name: `Yours: ${name}`, blob: file.blob, size: like?.size, turn: 'auto', words: new RegExp(`\\byours: ${name}(?!\\p{L})${like ? `|${like.words.source}` : ''}`, 'iu') } }, rest); }
  return MODELS.mine;
}
