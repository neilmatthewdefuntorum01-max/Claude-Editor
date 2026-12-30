// Ang mga tauhan ng app: mga karakter ng kit na may makabagong bihis. Puting bilog na ulo ang lahat (default ng kit).
import { LOOKS, SHAPES } from './kit/chars/charparts';

const dark = '#231815';
const add = (name, base, look) => { LOOKS[name] = { ...LOOKS[base], ...look }; SHAPES[name] = SHAPES[base]; };
add('tatay', 'mechanic', { outfit: 'vest', hat: 'cap', hatCol: '#2a7ac0', hair: dark, main: '#f4f1ea', second: '#7fb7e0', accent: '#f2b234', pants: '#5a4436', noTie: true, mustache: true, bigArms: false, wide: 1.04 });
add('student', 'youngman', { outfit: 'vest', hat: undefined, hair: dark, main: '#d0402f', second: '#ffffff', accent: '#2a4f9a', pants: '#2a4f8a', scale: 0.86 });
add('girl', 'youngwoman', { hair: '#3a2018', main: '#f2b61e', second: '#ffffff', accent: '#2a5f9a', dots: undefined, scale: 0.86 });
add('youngman2', 'youngman', { outfit: 'overalls', hat: undefined, hairStyle: 'kid', hair: dark, main: '#f6f1e4', second: '#e07a1f', accent: '#f2b234' });
add('ate', 'youngwoman', { hair: '#2a1a18', main: '#e0457b', accent: '#7a1f4a', dots: '#ffd9e6' });
add('lola', 'grandma', { main: '#9a72c4', accent: '#f2c33a', dots: '#f7d86a' });
add('boss', 'banker', { hat: undefined, hair: dark, main: '#2c3e6b', pants: '#22304f', accent: '#c8322a' });
add('worker', 'shopper2', { hat: undefined, hair: dark, main: '#6fb4e6', second: '#ffffff', accent: '#20386b', pants: '#26324e', mustache: false });
add('guro', 'teacher', { hair: '#3a2018', main: '#d8433a', accent: '#7a1f1a', dots: '#ffe1d6' });
add('bata', 'kid', { hat: undefined, hair: dark, main: '#38a169', second: '#2a4f8a' });
