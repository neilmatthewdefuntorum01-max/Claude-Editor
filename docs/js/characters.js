// The five workers: box robots on wheels. Same body, own colour, own gadget on top.
const INK = '#111111';
const LED = '#c6ff4a';
const SKIN = { sachi: '#e8412f', nofie: '#12a594', cloud: '#8a55e0', bruno: '#2456e6', oreo: '#ffb81c' };

// LED eyes: rows of a 5x4 grid, drawn twice. CSS shows one mood at a time.
const eye = (x, rows) => rows.flatMap((r, y) => [...r].map((c, i) => (c === '#' ? `<rect x="${x + i * 5}" y="${40 + y * 5}" width="4" height="4" rx="1"/>` : ''))).join('');
const eyes = (l, r = l) => `<g fill="${LED}">${eye(29, l)}${eye(59, r)}</g>`;
const FACES = `<g class="mood calm"><g class="eyes">${eyes(['.###.', '#####', '#####', '.###.'])}</g></g>
  <g class="mood happy">${eyes(['..#..', '.###.', '##.##', '#...#'])}</g>
  <g class="mood busy">${eyes(['##...', '####.', '#####', '.###.'], ['...##', '.####', '#####', '.###.'])}</g>`;

const TOP = {
  sachi: `<path d="M56 20V7" stroke="${INK}" stroke-width="4"/><circle cx="56" cy="3" r="6" fill="#fff" stroke="${INK}" stroke-width="3"/>`,
  nofie: `<path d="M58 20v-6" stroke="${INK}" stroke-width="4"/><path d="M42-1c2 20 30 20 32 0z" fill="#fff" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>`,
  cloud: `<g transform="rotate(32 66 12)"><path d="M62-2h8v24h-8z" fill="#fff" stroke="${INK}" stroke-width="3"/><path d="M62-2h8l-4-7z" fill="${INK}"/></g>`,
  bruno: `<path d="M38 20V9h34v11z" fill="#fff" stroke="${INK}" stroke-width="3"/><path d="M37 8L70-4l3 7-33 10z" fill="${INK}"/><path d="M47 5l4 5M58 1l4 5" stroke="#fff" stroke-width="3"/>`,
  oreo: `<path d="M46 20v-8" stroke="${INK}" stroke-width="4"/><path d="M40 5h10l18-9v24L50 13H40z" fill="#fff" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>`,
};

const top = (id) => `${TOP[id]}
  <path d="M84 20q8 0 11 7l11 46q2 9 2 16v26q0 7-7 7H80z" fill="${SKIN[id]}" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/><path d="M84 20q8 0 11 7l11 46q2 9 2 16v26q0 7-7 7H80z" fill="#000" opacity=".28"/>
  <path d="M33 20h47q8 0 9 8l7 84q0 10-9 10H23q-9 0-9-10l8-84q1-8 11-8z" fill="${SKIN[id]}" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>
  <path d="M34 25h45" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity=".45"/>
  <path d="M30 32h53q4 0 4 4l4 37q0 6-6 6H26q-6 0-6-6l5-37q0-4 5-4z" fill="${INK}"/>
  ${FACES}
  <g fill="#4a4a4a" stroke="#8c8c8c" stroke-width="1.500"><circle cx="41" cy="69" r="6"/><circle cx="71" cy="69" r="6"/></g><circle cx="39.500" cy="67.500" r="1.800" fill="#fff"/><circle cx="69.500" cy="67.500" r="1.800" fill="#fff"/>
  <g stroke="${INK}" stroke-width="3" stroke-linecap="round" opacity=".55"><path d="M46 92h20M46 99h20"/></g>`;

const wheel = (x, y, r, id) => `<g class="wheel" data-c="${x} ${y}"><circle cx="${x}" cy="${y}" r="${r}" fill="${INK}"/><circle cx="${x}" cy="${y}" r="${r - 6}" fill="${SKIN[id]}"/><path d="M${x - r + 8} ${y}h${2 * r - 16}M${x} ${y - r + 8}v${2 * r - 16}" stroke="${INK}" stroke-width="3" opacity=".6"/><circle cx="${x}" cy="${y}" r="3" fill="#fff"/></g>`;
const bot = (id) => `${wheel(100, 134, 18, id)}${top(id)}${wheel(26, 136, 22, id)}${wheel(80, 136, 22, id)}`;
export const avatar = (id) => `<svg viewBox="0 -14 122 174" aria-hidden="true">${bot(id)}</svg>`;

// For the office, wheels on the floor at (0,0). The arm, paddle and cup only show on a break.
const ARM = `<g transform="translate(17 10)"><g class="arm"><path d="M79 81V106" stroke="${INK}" stroke-width="7" stroke-linecap="round"/><circle cx="79" cy="108" r="6" fill="#fff" stroke="${INK}" stroke-width="3"/>
  <g class="paddle"><path d="M79 108v12" stroke="${INK}" stroke-width="6"/><rect x="66" y="117" width="26" height="32" rx="11" fill="#fff" stroke="${INK}" stroke-width="3.500"/></g>
  <g class="cup" transform="rotate(150 79 108)"><rect x="70" y="94" width="18" height="20" rx="3" fill="#fff" stroke="${INK}" stroke-width="3"/><rect x="71.500" y="101" width="15" height="7" fill="${INK}"/><path d="M75 89c-3-5 3-7 0-12M83 89c-3-5 3-7 0-12" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round"/></g></g></g>`;
export const figure = (id) => `<ellipse rx="21" ry="5" fill="#111111" opacity=".25"/><g class="fig"><g transform="scale(.42) translate(-60 -158)">${bot(id)}${ARM}</g></g>`;
