// Where the offices stand, in metres, and how big each one is: as wide as the arcade. Mijo and Bob have theirs on the north end. Blender reads this file too.
export const ROOMS = { nofie: [0, -8.1], cloud: [7.95, -8.1], bitong: [15.8, -8.1], cooper: [24.1, -8.1], sachi: [-1.8, 3.1], bruno: [7.95, 3.1], oreo: [24.1, 0], casper: [24.1, 8.1], tofu: [24.1, 16.2], fluppy: [24.1, 24.3], mijo: [7.95, -16.2], bob: [15.8, -16.2] };
export const ROOM = [6.45, 6.5];
/** Sachi is the manager, so hers is the biggest: x, y, width, depth. ROOMS.sachi is the middle of it, where the desk stands. */
export const MANAGER = [-3.6, 2.4, 10.05, 7.2];
/** The whole office of a bot, wall to wall. */
export const officeOf = (id) => (id === 'sachi' ? MANAGER : [...ROOMS[id], ...ROOM]);
