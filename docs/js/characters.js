// The five workers: round white heads, ink outlines, stick arms and legs, bright clothes.
const INK = '#15101c';
const line = (d, w = 4, more = '') => `<path d="${d}" fill="none" stroke="${INK}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${more}/>`;
const shape = (d, fill, w = 4) => `<path d="${d}" fill="${fill}" stroke="${INK}" stroke-width="${w}" stroke-linejoin="round"/>`;
const TORSO = 'M42 74h36c5 9 8 22 7 32-1 8-6 10-12 10H47c-6 0-11-2-12-10-1-10 2-23 7-32z';

const HEAD = `<ellipse cx="60" cy="44" rx="32" ry="31" fill="#fff" stroke="${INK}" stroke-width="4"/>`;
// Three moods; CSS shows one at a time.
const FACES = `<g class="mood calm"><g class="eyes"><circle cx="49" cy="45" r="7" fill="#fff" stroke="${INK}" stroke-width="2.600"/><circle cx="71" cy="45" r="7" fill="#fff" stroke="${INK}" stroke-width="2.600"/><circle cx="50" cy="45.500" r="2.500" fill="${INK}"/><circle cx="70" cy="45.500" r="2.500" fill="${INK}"/></g>${line('M53 61q7 6 14 0', 3)}</g>
  <g class="mood happy">${line('M42 46q6-8 12 0M66 46q6-8 12 0', 3)}<path d="M51 57h18q-1 11-9 11t-9-11z" fill="#8e1f2b" stroke="${INK}" stroke-width="2.600" stroke-linejoin="round"/><g fill="#ffb3ae"><ellipse cx="41" cy="55" rx="5" ry="3.200"/><ellipse cx="79" cy="55" rx="5" ry="3.200"/></g></g>
  <g class="mood busy">${line('M41 37l13 5M79 37l-13 5', 3.500)}<circle cx="49" cy="47" r="3.200" fill="${INK}"/><circle cx="71" cy="47" r="3.200" fill="${INK}"/><rect x="50" y="56" width="20" height="10" rx="4" fill="#fff" stroke="${INK}" stroke-width="2.600"/>${line('M50 61h20M57 56v10M63 56v10', 1.500)}<path d="M85 24c5 7 6 9 3 12-3 2-7 0-6-4z" fill="#7cc8ff" stroke="${INK}" stroke-width="1.800"/></g>`;

// back = behind the head, body = clothes, front = over the face
const LOOK = {
  // Brown bob, headset, red blazer and tie
  sachi: {
    back: shape('M26 44c-3-44 71-44 68 0 1 13 2 25-5 32H31c-7-7-6-19-5-32z', '#6b3420'),
    body: `${shape(TORSO, '#e2492f')}<path d="M50 75l10 14 10-14z" fill="#fff" stroke="${INK}" stroke-width="2"/><path d="M60 84l5 6-3 18h-4l-3-18z" fill="#ffc42e" stroke="${INK}" stroke-width="2"/>`,
    front: `${shape('M28 41c2-31 62-31 64 0-13-2-22-7-28-16-7 10-20 15-36 16z', '#6b3420', 3)}${line('M25 42c0-46 70-46 70 0', 3.500)}<rect x="20" y="40" width="10" height="17" rx="5" fill="#ffc42e" stroke="${INK}" stroke-width="2.600"/><rect x="90" y="40" width="10" height="17" rx="5" fill="#ffc42e" stroke="${INK}" stroke-width="2.600"/>${line('M25 57q3 14 20 12', 2.600)}<circle cx="46" cy="69" r="3.400" fill="${INK}"/>`,
  },
  // Black hair in a bun, big glasses, teal polka dots
  nofie: {
    back: `<circle cx="60" cy="9" r="10" fill="#2a2130" stroke="${INK}" stroke-width="3"/>`,
    body: `${shape(TORSO, '#1b9c93')}<g fill="#fff"><circle cx="49" cy="84" r="3"/><circle cx="62" cy="81" r="3"/><circle cx="74" cy="87" r="3"/><circle cx="44" cy="97" r="3"/><circle cx="57" cy="95" r="3"/><circle cx="69" cy="100" r="3"/><circle cx="51" cy="108" r="3"/><circle cx="79" cy="105" r="3"/></g>`,
    front: `${shape('M28 42c0-34 64-34 64 0-5-9-14-15-32-15s-27 6-32 15z', '#2a2130', 3)}<g fill="none" stroke="#c0392b" stroke-width="3.500"><circle cx="48" cy="46" r="11.500"/><circle cx="72" cy="46" r="11.500"/><path d="M36 44l-7-3M84 44l7-3"/></g>`,
  },
  // Curly hair, red beret, pencil, striped sweater
  cloud: {
    back: `<g fill="#d98a3d" stroke="${INK}" stroke-width="3"><circle cx="30" cy="34" r="10"/><circle cx="27" cy="48" r="9"/><circle cx="90" cy="34" r="10"/><circle cx="93" cy="48" r="9"/></g>`,
    body: `${shape(TORSO, '#fff')}<g fill="#7a55d6"><path d="M41 77h38l3 7H38zM36.500 91h47l1 7h-49zM36 105h48q-1 7-7 9H43q-6-2-7-9z"/></g><path d="${TORSO}" fill="none" stroke="${INK}" stroke-width="4"/>`,
    front: `${shape('M27 29c1-22 24-27 41-24 17 2 29 11 26 21-2 6-15 6-32 4-15-1-26 5-35-1z', '#e2492f', 3.500)}${line('M66 5l3-6', 4)}<g transform="rotate(24 95 40)"><rect x="92" y="24" width="6" height="24" fill="#ffc42e" stroke="${INK}" stroke-width="2"/><path d="M92 48h6l-3 7z" fill="#fff" stroke="${INK}" stroke-width="2"/></g>`,
  },
  // Director's cap, moustache, reflective crew vest
  bruno: {
    back: '',
    body: `${shape(TORSO, '#2f55c4')}<path d="M37 95h46l1.500 7h-49z" fill="#e8f0ff" stroke="${INK}" stroke-width="2"/><path d="M47 75v41M73 75v41" stroke="#e8f0ff" stroke-width="5"/><path d="M60 75v40" stroke="${INK}" stroke-width="2.500"/><path d="${TORSO}" fill="none" stroke="${INK}" stroke-width="4"/>`,
    front: `<path d="M60 57c-5-5-16-4-18 4 7 1 13 1 18-2 5 3 11 3 18 2-2-8-13-9-18-4z" fill="#3a2418" stroke="${INK}" stroke-width="2" class="tache"/>${shape('M27 33c0-38 66-38 66 0z', '#2f3440', 3.500)}${shape('M22 32c22-7 54-7 76 0 2 4 1 6-2 7-22-6-50-6-72 0-3-1-4-3-2-7z', '#1c2029', 3)}<path d="M54 13l14 7-14 7z" fill="#ffc42e" stroke="${INK}" stroke-width="2"/>`,
  },
  // Black hair with a white streak, earrings, yellow daisy print
  oreo: {
    back: shape('M27 40c-2-40 68-40 66 0 1 18 7 28 1 34-8 4-60 4-68 0-6-6 0-16 1-34z', '#17131d'),
    body: `${shape(TORSO, '#ffc42e')}${[[49, 85], [68, 83], [44, 100], [60, 98], [76, 101], [53, 111], [69, 111]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3.400" fill="none" stroke="#fff" stroke-width="3" stroke-dasharray="2.500 1.800"/><circle cx="${x}" cy="${y}" r="1.800" fill="#e2492f"/>`).join('')}`,
    front: `${shape('M28 43c0-36 64-36 64 0-8-3-13-9-16-18-10 9-30 14-48 18z', '#17131d', 3)}<path d="M61 15c8 1 13 5 15 10-5 4-10 7-17 9 3-6 4-13 2-19z" fill="#fff"/><circle cx="27" cy="58" r="3.600" fill="#ff6fa0" stroke="${INK}" stroke-width="2"/><circle cx="93" cy="58" r="3.600" fill="#ff6fa0" stroke="${INK}" stroke-width="2"/>`,
  },
};
const top = (id) => `${LOOK[id].back}${LOOK[id].body}${HEAD}${FACES}${LOOK[id].front}`;

export const avatar = (id) => `<svg viewBox="4 -6 112 122" aria-hidden="true">${top(id)}</svg>`;

// Full body for the office, feet at (0,0). The paddle and cup only show when needed.
const leg = (x) => `<g class="leg">${line(`M${x} 112V155`, 6)}${line(`M${x} 156h7`, 6)}</g>`;
const arm = (x, held = '') => `<g class="arm">${line(`M${x} 81V106`, 5)}<circle cx="${x}" cy="108" r="4.500" fill="${INK}"/>${held}</g>`;
const HELD = `<g class="paddle"><path d="M79 108v12" stroke="${INK}" stroke-width="6"/><rect x="66" y="117" width="26" height="32" rx="11" fill="#18c2a9" stroke="${INK}" stroke-width="3.500"/></g>
  <g class="cup" transform="rotate(150 79 108)"><rect x="70" y="94" width="18" height="20" rx="3" fill="#fff" stroke="${INK}" stroke-width="3"/><rect x="71.500" y="101" width="15" height="7" fill="#d63c22"/><path d="M75 89c-3-5 3-7 0-12M83 89c-3-5 3-7 0-12" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round"/></g>`;
export const figure = (id) => `<ellipse rx="16" ry="4.500" fill="#160a26" opacity=".25"/><g class="fig"><g transform="scale(.42) translate(-60 -158)">${leg(52)}${leg(68)}${arm(41)}${top(id)}${arm(79, HELD)}</g></g>`;
