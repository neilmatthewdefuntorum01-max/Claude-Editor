// Mga karakter ng opisina, gawa sa SVG.
const eyes = (y = 50, dx = 13, c = '#2b1650') => `<g class="eyes" fill="${c}"><ellipse cx="${60 - dx}" cy="${y}" rx="4.2" ry="5.4"/><ellipse cx="${60 + dx}" cy="${y}" rx="4.2" ry="5.4"/><circle cx="${61.5 - dx}" cy="${y - 2}" r="1.5" fill="#fff"/><circle cx="${61.5 + dx}" cy="${y - 2}" r="1.5" fill="#fff"/></g>`;
const smile = (y = 62) => `<path d="M53 ${y}q7 7 14 0" fill="none" stroke="#2b1650" stroke-width="2.6" stroke-linecap="round"/>`;
const body = (c, d) => `<path d="M26 122c0-26 13-39 34-39s34 13 34 39z" fill="${c}"/><path d="M72 85c14 5 22 17 22 37H78c0-16-2-28-6-37z" fill="${d}"/>`;

const FACE = {
  // Shiba na may headset at kurbata
  sachi: `${body('#e2492f', '#b8341d')}<path d="M54 84l6 8 6-8 2 5-8 24-8-24z" fill="#ffc42e"/>
    <path d="M30 42l2-28 20 14zM90 42l-2-28-20 14z" fill="#e8953a"/><path d="M35 33l1-11 9 7zM85 33l-1-11-9 7z" fill="#ffe1c2"/>
    <ellipse cx="60" cy="52" rx="33" ry="31" fill="#f0a24a"/><path d="M60 83c18 0 31-11 32-25-9-3-18-1-24 5h-16c-6-6-15-8-24-5 1 14 14 25 32 25z" fill="#fff3e2"/>
    ${eyes(48)}<ellipse cx="60" cy="58" rx="5" ry="3.6" fill="#2b1650"/>${smile(65)}
    <path d="M27 50a33 33 0 0 1 66 0" fill="none" stroke="#2b1650" stroke-width="4"/><rect x="21" y="46" width="10" height="17" rx="5" fill="#2b1650"/><path d="M26 62q2 14 20 13" fill="none" stroke="#2b1650" stroke-width="2.6"/><circle cx="47" cy="75" r="3" fill="#ffc42e"/>`,
  // Kuwago na may salamin
  nofie: `${body('#1c7c7c', '#125c5c')}<path d="M44 92h32v30H44z" fill="#bfe6dd" opacity=".9"/>
    <path d="M29 30l10-15 14 12zM91 30l-10-15-14 12z" fill="#7a4a2b"/><ellipse cx="60" cy="52" rx="34" ry="32" fill="#94603a"/>
    <circle cx="46" cy="50" r="16" fill="#fff1d6"/><circle cx="74" cy="50" r="16" fill="#fff1d6"/>${eyes(50, 14)}
    <g fill="none" stroke="#2b1650" stroke-width="3"><circle cx="46" cy="50" r="15"/><circle cx="74" cy="50" r="15"/></g><path d="M54 62h12l-6 10z" fill="#ffb01f"/>`,
  // Ulap na may beret at lapis
  cloud: `${body('#6d4bc3', '#5334a3')}
    <g fill="#c9dcf7"><circle cx="38" cy="57" r="19"/><circle cx="83" cy="57" r="19"/><rect x="36" y="46" width="50" height="32" rx="14"/></g>
    <g fill="#fff"><circle cx="36" cy="53" r="18"/><circle cx="54" cy="38" r="22"/><circle cx="76" cy="43" r="19"/><circle cx="85" cy="55" r="16"/><rect x="30" y="46" width="60" height="26" rx="13"/></g>
    ${eyes(53)}${smile(62)}<circle cx="38" cy="62" r="4" fill="#ffb9b0"/><circle cx="82" cy="62" r="4" fill="#ffb9b0"/>
    <path d="M36 24c4-14 38-18 46-4 3 6-10 8-24 8s-23 1-22-4z" fill="#e2492f"/><path d="M60 11l3-6" stroke="#b8341d" stroke-width="4" stroke-linecap="round"/>
    <path d="M94 40l7-22 6 2-7 22-6 5z" fill="#ffc42e"/><path d="M94 40l6 2-6 5z" fill="#2b1650"/>`,
  // Oso na may director cap
  bruno: `${body('#2f3f8f', '#212e70')}<circle cx="32" cy="29" r="12" fill="#6e4024"/><circle cx="88" cy="29" r="12" fill="#6e4024"/><circle cx="32" cy="29" r="6" fill="#c98d5f"/><circle cx="88" cy="29" r="6" fill="#c98d5f"/>
    <ellipse cx="60" cy="53" rx="35" ry="31" fill="#84502f"/><ellipse cx="60" cy="65" rx="17" ry="13" fill="#e3b58b"/>${eyes(49, 15)}<ellipse cx="60" cy="59" rx="6" ry="4.2" fill="#2b1650"/>${smile(66)}
    <path d="M30 34c2-20 58-20 60 0z" fill="#2b1650"/><path d="M28 34h64q12 2 14 7H28z" fill="#160a26"/><path d="M54 24l12 5-12 5z" fill="#ffc42e"/>`,
  // Itim at puting pusa na may megaphone
  oreo: `${body('#ffc42e', '#e59d05')}<path d="M30 45l-1-31 21 15zM90 45l1-31-21 15z" fill="#221a2c"/><path d="M34 32l0-10 9 7zM86 32l0-10-9 7z" fill="#ff9d92"/>
    <ellipse cx="60" cy="53" rx="33" ry="30" fill="#221a2c"/><path d="M60 28c-5 12-8 18-14 24-7 7-10 13-6 19 5 8 12 12 20 12s15-4 20-12c4-6 1-12-6-19-6-6-9-12-14-24z" fill="#fff"/>
    ${eyes(50)}<path d="M56 60h8l-4 5z" fill="#ff7d6e"/>${smile(66)}<g stroke="#fff" stroke-width="1.6" stroke-linecap="round" opacity=".8"><path d="M35 62l-13-2M35 67l-12 3M85 62l13-2M85 67l12 3"/></g>
    <path d="M84 94l20-10v24l-20-7z" fill="#e2492f"/><rect x="77" y="93" width="8" height="9" rx="2" fill="#2b1650"/>`,
};

export const avatar = (id) => `<svg viewBox="0 0 120 122" aria-hidden="true">${FACE[id]}</svg>`;

// Buong katawan para sa opisina: paa sa (0,0), may paddle at tasa na ipinapakita lang kapag kailangan.
const leg = (x) => `<g class="leg"><rect x="${x - 7}" y="114" width="14" height="24" rx="6" fill="#2b1650"/><rect x="${x - 8}" y="132" width="19" height="9" rx="4.500" fill="#fff"/></g>`;
export const figure = (id) => `<ellipse rx="17" ry="4.500" fill="#160a26" opacity=".22"/><g class="fig"><g transform="scale(.46) translate(-60 -141)">${leg(48)}${leg(72)}${FACE[id]}
  <g class="paddle"><path d="M92 102l14-12" stroke="#2b1650" stroke-width="6" stroke-linecap="round"/><rect x="100" y="62" width="25" height="31" rx="11" fill="#18a999" stroke="#fff" stroke-width="3"/></g>
  <g class="cup"><rect x="84" y="92" width="18" height="21" rx="4" fill="#fff"/><rect x="84" y="98" width="18" height="8" fill="#d63c22"/><path d="M89 87c-3-5 3-7 0-12M97 87c-3-5 3-7 0-12" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round"/></g></g></g>`;
