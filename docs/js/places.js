// The five places on the east side of the island: where everyone stands, what they look at and what they do there.
// Metres from the back left corner; the third number is the height of the floor. Keep in step with office3d/places.json.
const DECK = 1.2;
export const PLACES = {
  meet: { name: 'Meeting room', go: 'Team meeting', area: [15.8, 0, 22.6, 6.7], spots: {
    meet1: { at: [16.95, 1.35], look: [19.2, 4.2], act: 'lead', doing: 'Leading the meeting', tag: 'Leading' },
    ...Object.fromEntries([[17.9, 4.62], [19.2, 4.62], [20.5, 4.62], [16.75, 3.4], [21.65, 3.4]].map((at, i) => [`meet${i + 2}`, { at, look: i > 2 ? [19.2, 3.4] : [at[0], 0], act: 'sit', doing: 'In a meeting', tag: 'Meeting' }])),
    ...Object.fromEntries([16.75, 17.72, 18.69, 19.66, 20.63, 21.6].map((x, i) => [`meet${i + 7}`, { at: [x, 5.6], look: [x, 0], act: 'listen', doing: 'In a meeting', tag: 'Meeting' }])) } }, // twelve workers: six seats, six stand behind
  eat: { name: 'Cafeteria', go: 'Cafeteria', area: [15.8, 6.7, 22.6, 13.5], spots: {
    eat1: { at: [16.55, 11.3], look: [17.7, 11.3], act: 'eat', doing: 'Eating lunch', tag: 'Lunch' }, eat2: { at: [18.85, 11.3], look: [17.7, 11.3], act: 'drink', doing: 'Having a drink', tag: 'Drink' },
    eat3: { at: [20.7, 10.0], look: [20.7, 11.15], act: 'eat', doing: 'Eating lunch', tag: 'Lunch' }, eat4: { at: [20.7, 12.3], look: [20.7, 11.15], act: 'drink', doing: 'Having a drink', tag: 'Drink' },
    eat5: { at: [17.0, 8.95], look: [16.45, 7.2], act: 'vend', doing: 'At the vending machine', tag: 'Vending' }, eat6: { at: [19.3, 9.0], look: [19.3, 7.2], act: 'pick', doing: 'Choosing food', tag: 'Food' } } },
  roof: { name: 'Rooftop garden', go: 'Rooftop garden', area: [15.8, 13.5, 24, 20.6], spots: {
    roof1: { at: [20.72, 15.75, DECK], look: [24.4, 15.75], act: 'rest', doing: 'Relaxing on a bench', tag: 'Relaxing' }, roof2: { at: [20.72, 18.15, DECK], look: [24.4, 18.15], act: 'rest', doing: 'Relaxing on a bench', tag: 'Relaxing' },
    roof3: { at: [21.5, 16.95, DECK], look: [24.4, 16.95], act: 'gaze', doing: 'Enjoying the city view', tag: 'City view' }, roof4: { at: [18.6, 18.6, DECK], look: [18.6, 20], act: 'water', doing: 'Watering the flowers', tag: 'Flowers' },
    roof5: { at: [18.0, 15.3, DECK], look: [18, 14], act: 'stroll', doing: 'Strolling in the garden', tag: 'Stroll', loop: 'roof6' }, roof6: { at: [19.8, 18.6, DECK], look: [19.8, 20], act: 'stroll', doing: 'Strolling in the garden', tag: 'Stroll', loop: 'roof5' } } },
  film: { name: 'Cinema', go: 'Movie time', area: [15.8, 20.6, 22.6, 28.4], spots: Object.fromEntries([[17.6, 24.5], [19.2, 24.5], [20.8, 24.5], [17.6, 26.6, 0.3], [19.2, 26.6, 0.3], [20.8, 26.6, 0.3]].map((at, i) => [`film${i + 1}`, { at, look: [19.2, 21.4], act: 'watch', doing: 'Watching a movie', tag: 'Movie' }])) },
  gym: { name: 'Gym', go: 'Gym', area: [15.8, 28.4, 22.6, 35.6], spots: {
    gym1: { at: [17.0, 31.1, 0.19], look: [17.0, 29], act: 'run', doing: 'Running on the treadmill', tag: 'Treadmill' }, gym2: { at: [18.7, 31.1, 0.19], look: [18.7, 29], act: 'run', doing: 'Running on the treadmill', tag: 'Treadmill' },
    gym3: { at: [21.0, 32.75], look: [21.0, 34], act: 'lift', doing: 'Lifting weights', tag: 'Weights' }, gym4: { at: [20.7, 31.0], look: [20.7, 29.9], act: 'curl', doing: 'Working out with dumbbells', tag: 'Dumbbells' },
    gym5: { at: [18.2, 34.2], look: [17.1, 34.2], act: 'box', doing: 'Boxing', tag: 'Boxing' }, gym6: { at: [21.6, 34.55, 0.2], look: [19, 33.2], act: 'ball', doing: 'Exercising on the ball', tag: 'Gym ball' } } },
};
export const SPOTS = Object.assign({}, ...Object.values(PLACES).map((p) => p.spots));
export const placeOf = (at) => Object.keys(PLACES).find((id) => at in PLACES[id].spots) || '';

/** The avenue, the doors and the aisles between them. */
export const NODES = {
  av1: [15.1, 4.8], av2: [15.1, 10.3], av3: [15.1, 16.93], av4: [15.1, 20.4], av5: [15.1, 24.3], av6: [15.1, 28.5], av7: [15.1, 32.6], av0: [15.1, -1], avN: [15.1, -9.1], avL: [15.1, 1.55], laneA: [15.1, 6.75], laneB: [15.1, 13.5],
  meetA: [15.95, 2.2], meetB: [15.95, 5.55], meetC: [19.2, 5.55], cafeA: [17.0, 9.95], cafeB: [19.3, 9.95], cafeC: [19.6, 12.3], stairA: [15.8, 16.93], stairB: [17.15, 16.93, DECK], deckA: [18.0, 16.95, DECK], deckB: [20.0, 16.95, DECK],
  filmA: [16.35, 23.5], filmB: [16.35, 25.55, 0.3], filmC: [16.35, 24.3], gymA: [17.85, 32.6], gymB: [19.9, 32.6],
  ...Object.fromEntries([17.6, 19.2, 20.8].flatMap((x, i) => [[`rowA${i}`, [x, 23.5]], [`rowB${i}`, [x, 25.75, 0.3]]])),
  ...Object.fromEntries(Object.entries(SPOTS).map(([id, s]) => [id, s.at])),
};
export const EDGES = [
  ['gate', 'av2'], ['gardenR', 'av3'], ['plaza', 'av4'], ['sideR', 'av6'], ['av3', 'av4'], ['av4', 'av5'], ['av5', 'av6'], ['av6', 'av7'], ['av0', 'avL'], ['avL', 'av1'], ['avN', 'av0'], ['av1', 'laneA'], ['laneA', 'av2'], ['av2', 'laneB'], ['laneB', 'av3'],
  ['av1', 'meetA'], ['meetA', 'meet1'], ['meetA', 'meet5'], ['av1', 'meetB'], ['meetB', 'meet2'], ['meetB', 'meetC'], ['meetC', 'meet3'], ['meetC', 'meet4'], ['meetC', 'meet6'], ['meetB', 'meet7'], ['meetC', 'meet8'], ['meetC', 'meet9'], ['meetC', 'meet10'], ['meetC', 'meet11'], ['meetC', 'meet12'],
  ['av2', 'cafeA'], ['cafeA', 'eat1'], ['cafeA', 'eat5'], ['cafeA', 'cafeB'], ['cafeB', 'eat6'], ['cafeB', 'eat2'], ['cafeB', 'eat3'], ['cafeB', 'cafeC'], ['cafeC', 'eat4'],
  ['av3', 'stairA'], ['stairA', 'stairB'], ['stairB', 'deckA'], ['deckA', 'roof5'], ['deckA', 'roof4'], ['deckB', 'roof1'], ['deckB', 'roof2'], ['deckB', 'roof3'], ['roof4', 'roof6'], ['roof6', 'deckB'], ['roof5', 'deckB'],
  ['av5', 'filmC'], ['filmC', 'filmA'], ['filmC', 'filmB'], ['filmA', 'rowA0'], ['rowA0', 'rowA1'], ['rowA1', 'rowA2'], ['filmB', 'rowB0'], ['rowB0', 'rowB1'], ['rowB1', 'rowB2'], ...[0, 1, 2].flatMap((i) => [[`rowA${i}`, `film${i + 1}`], [`rowB${i}`, `film${i + 4}`]]),
  ['av7', 'gymA'], ['gymA', 'gymB'], ['gymA', 'gym1'], ['gymA', 'gym2'], ['gymA', 'gym5'], ['gymB', 'gym3'], ['gymB', 'gym4'], ['gymB', 'gym6'],
];

const ASK = {
  meet: /^(?:(?:call|start|hold|have)\s+(?:a |the )?(?:quick |team )?meeting|(?:team )?meeting(?: time| na| tayo)?|mag-?meeting(?: na)?(?: tayo| kayo)?|(?:patawag|magpatawag)(?: ka)?(?: ng)? meeting)$/,
  eat: /^(?:(?:go|send (?:them|everyone|the team)) to (?:the )?cafeteria|lunch(?: time| break)|kain(?: na)?(?: muna)?(?: tayo| kayo)?)$/,
  roof: /^(?:(?:go|send (?:them|everyone|the team)) to the (?:rooftop|roof)(?: garden)?|punta(?: kayo)? sa rooftop)$/,
  film: /^(?:(?:go|send (?:them|everyone|the team)) to the (?:cinema|movies)|movie (?:time|night)|nood(?: na)?(?: muna)?(?: tayo| kayo)?(?: ng movie)?)$/,
  gym: /^(?:(?:go|send (?:them|everyone|the team)) to the gym|gym time|(?:mag-?)?(?:gym|exercise|workout)(?: na)?(?: muna)?(?: tayo| kayo))$/,
};
/** “Call a meeting”, “movie time”: which place the user sends the team to. Topics for a video never match. */
export function placeAsked(text) {
  const t = text.toLowerCase().replace(/^(?:(?:hey|hi|ok|okay|sige|please|paki|sachi|everyone|team)[\s,]+)+/, '').replace(/[.!,?\s]+$/, '').trim();
  return Object.keys(ASK).find((id) => ASK[id].test(t)) || '';
}

/** What a bot says to itself. Nothing here reports on work: that comes from the real task. */
const ALONE = {
  desk: ['Comfy.', 'Ready when you are!', 'All set, boss.', 'Love this office.'], work: ['On it!', 'Working on it.', 'Focus mode.'], walk: ["Let's go!", 'Wait for me!', 'La la la…', 'Off we go!'],
  cafe: ['Comfy.', 'Coffee time.', 'So relaxing.', 'Recharging…'], eat: ['Yum!', 'So good.', 'One more bite.'], roof: ['Fresh air!', 'Comfy.', 'What a view!'], film: ['Popcorn!', 'So exciting!', 'Comfy.'], gym: ['Phew!', 'Almost there!', 'So strong!'], play: ['Woohoo!', "Let's play!", 'Game on!'], meet: ['Good idea.'],
};
export const alone = (where) => ALONE[where] || ALONE.cafe;

/** Small talk when two of them share a place. */
export const TALK = {
  meet: ['Good point.', 'I agree.'],
  eat: ['This is delicious!', 'Are you full yet?', 'Want to share?', 'Best break of the day.', 'Try the donuts!'],
  roof: ['What a view!', 'So comfy here.', 'Smell the flowers.', 'So peaceful up here.', 'The city looks alive.'],
  film: ['Shh, the best part!', 'Great shot!', 'Pass the popcorn.', 'I love this scene.', 'No spoilers!'],
  gym: ['One more rep!', 'You can do it!', 'Feeling strong.', 'Beep. Battery at 110%.'],
  play: ['Nice shot!', 'Rematch?', 'I almost had it!', 'Your turn.', 'Good game!'],
  hall: ['Hi, {name}!', 'Hello, {name}!', 'See you there, {name}.', "Let's go, {name}!", 'Break time, {name}!'],
};
