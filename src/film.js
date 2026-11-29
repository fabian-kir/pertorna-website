// The film's clock, shared by the scene and the page so captions and action cannot drift apart.
// The scene is choreographed on its own clock. The film plays that clock straight, except for the
// assistant's part (scene seconds 13.6 to 19.4), which plays at half speed: it is the one part
// that has to be followed step by step to be understood. `sceneTime` turns a second of the film
// into a second of the scene; everything below is in seconds of the film.
const SLOW = [13.6, 19.4], EXTRA = SLOW[1] - SLOW[0];
export const sceneTime = t => t <= SLOW[0] ? t : t >= SLOW[1] + EXTRA ? t - EXTRA : SLOW[0] + (t - SLOW[0]) / 2;
export const DURATION = 46 + EXTRA;
// Second at which each of the seven captions takes over.
export const BEATS = [0, 6, 13, 19.5 + EXTRA, 25 + EXTRA, 34.9 + EXTRA, 40.5 + EXTRA];
// The sign behind Luca: how interaction workers (managers, professionals and other high-skill
// knowledge workers) spend the average working week. McKinsey Global Institute, "The social
// economy: Unlocking value and productivity through social technologies", July 2012. `core` is the
// work the person was hired for. The scene draws the chart from this and the page lists it;
// `short` is the name a slice goes by where there is little room.
export const WORKWEEK = {
  source: 'https://www.mckinsey.com/industries/technology-media-and-telecommunications/our-insights/the-social-economy',
  slices: [
    { label: 'Role-specific tasks', short: 'The job itself', share: 39, core: true },
    { label: 'Reading and answering email', short: 'Email', share: 28 },
    { label: 'Searching and gathering information', short: 'Searching', share: 19 },
    { label: 'Communicating and collaborating internally', short: 'Coordinating', share: 14 },
  ],
};
// The pebble never leaves. At the end of the film it flies, between these two seconds, to the
// bottom right corner of the screen, where the page's own pebble takes over and stays through
// the rest of the page.
export const PEBBLE_DOCKS = [40.3 + EXTRA, 41.9 + EXTRA];
// A wide frame has room for the captions beside the action, top left; any other frame runs them
// across the top with the action below. The scene frames its shots by this and the page lays out by it.
export const isWide = (width, height) => width > 900 && width / height >= 1.5;
