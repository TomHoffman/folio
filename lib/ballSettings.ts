/** Tuning values for the hero balls, shared by the ball layer and the settings panel. */

/** Each new ball takes one of these at random while `mixed` is on. */
export const BALL_PALETTE = ["#ffdb12", "#69f1d8"];

export type BallSettings = {
  /** Smallest ball diameter, px. Each new ball gets a random size between this and `sizeMax`. */
  sizeMin: number;
  /** Largest ball diameter, px. Set equal to `sizeMin` for balls all the same size. */
  sizeMax: number;
  /** The one colour every ball takes when `mixed` is off. */
  colour: string;
  /** Draw balls as soft blobs that flatten, bulge and wobble, rather than squashed circles. */
  organic: boolean;
  /** Pick each new ball's colour at random from `BALL_PALETTE`. */
  mixed: boolean;
  /** Balls launched together, side by side, when the page loads. */
  firstBurst: number;
  /** Seconds from one ball to the next, after the first launch. */
  interval: number;
  /** Adding more than this takes away the oldest. */
  maxBalls: number;
  /** Fastest sideways speed a ball starts with, px/s. */
  drift: number;
  /** Downward acceleration, px/s². */
  gravity: number;
  /** Multiplies the speed returned by every bounce. */
  bounce: number;
  /** How much a ball flattens when it bounces: 0 stays round. */
  squash: number;
  /** Multiplies how hard scrolling up throws the balls. */
  scrollJolt: number;
  /** Multiplies how hard clicking the hero throws the balls. */
  clickJolt: number;
  /** Once this many balls have settled, they are all thrown up in one big jump: 0 is off. */
  bigJumpAfter: number;
  /** How hard the big jump throws them. */
  bigJump: number;
  /** How hard every other ball hops when a new ball first bounces: 0 is off. */
  landingJump: number;
  /** How much of its speed the cursor hands on to balls it runs into: 0 is off, balls pass through. */
  cursorPush: number;
  /** Diameter of the solid area round the cursor that balls can't pass through, px. */
  cursorSize: number;
  /** How strongly the cursor drags balls sideways towards it: 0 is off. */
  magnet: number;
  /** How far from the cursor it reaches, px. */
  magnetReach: number;
  /** How soft the balls are, 0 to 1: above 0, a ball caught in a gap slowly squeezes through. */
  jelly: number;
  /** How fast it squeezes, as a multiple of the default. */
  jellySpeed: number;
};

export const DEFAULT_BALL_SETTINGS: BallSettings = {
  sizeMin: 16,
  sizeMax: 16,
  colour: "#c7ecf5",
  mixed: false,
  organic: true,
  firstBurst: 3,
  interval: 2.5,
  maxBalls: 150,
  drift: 120,
  gravity: 2400,
  bounce: 1,
  squash: 1,
  scrollJolt: 1,
  clickJolt: 1,
  landingJump: 0,
  bigJumpAfter: 50,
  bigJump: 1,
  cursorPush: 0.5,
  cursorSize: 16,
  magnet: 0,
  magnetReach: 220,
  jelly: 1,
  jellySpeed: 1,
};

/** Screens narrower than this count as mobile, px. */
const MOBILE_WIDTH = 768;

/** What changes from `DEFAULT_BALL_SETTINGS` on a mobile screen. */
const MOBILE_BALL_SETTINGS: Partial<BallSettings> = {
  sizeMin: 8,
  sizeMax: 8,
};

/** The defaults for this screen: smaller balls on mobile. The desktop ones on the server. */
export function defaultBallSettings(): BallSettings {
  const mobile =
    typeof window !== "undefined" &&
    window.matchMedia(`(max-width: ${MOBILE_WIDTH - 1}px)`).matches;
  return mobile ? { ...DEFAULT_BALL_SETTINGS, ...MOBILE_BALL_SETTINGS } : DEFAULT_BALL_SETTINGS;
}

type NumberKey = Exclude<keyof BallSettings, "colour" | "mixed" | "organic">;

type BallSettingControl = {
  key: NumberKey;
  label: string;
  min: number;
  max: number;
  step: number;
};

export const BALL_SETTING_GROUPS: { title: string; controls: BallSettingControl[] }[] = [
  {
    title: "Balls",
    controls: [
      { key: "sizeMin", label: "Smallest size (px)", min: 4, max: 60, step: 1 },
      { key: "sizeMax", label: "Largest size (px)", min: 4, max: 60, step: 1 },
      { key: "firstBurst", label: "Balls in the first launch", min: 1, max: 20, step: 1 },
      { key: "interval", label: "Seconds between balls", min: 0.1, max: 10, step: 0.1 },
      { key: "maxBalls", label: "Most balls at once", min: 5, max: 500, step: 5 },
      { key: "drift", label: "Sideways speed at launch", min: 0, max: 400, step: 5 },
    ],
  },
  {
    title: "Physics",
    controls: [
      { key: "gravity", label: "Gravity", min: 200, max: 6000, step: 100 },
      { key: "bounce", label: "Bounciness", min: 0, max: 1.5, step: 0.05 },
      { key: "squash", label: "Squash on bounce", min: 0, max: 2, step: 0.05 },
      { key: "scrollJolt", label: "Scroll up jolt", min: 0, max: 3, step: 0.1 },
      { key: "clickJolt", label: "Click jump", min: 0, max: 3, step: 0.1 },
      { key: "landingJump", label: "Hop when a new ball lands", min: 0, max: 3, step: 0.1 },
      { key: "bigJumpAfter", label: "Big jump after this many settle (0 is off)", min: 0, max: 300, step: 5 },
      { key: "bigJump", label: "Big jump strength", min: 0.2, max: 3, step: 0.1 },
    ],
  },
  {
    title: "Cursor",
    controls: [
      { key: "cursorPush", label: "Push (0 is off)", min: 0, max: 3, step: 0.1 },
      { key: "cursorSize", label: "Push size (px)", min: 4, max: 120, step: 2 },
      { key: "magnet", label: "Magnet pull (0 is off)", min: 0, max: 3, step: 0.1 },
      { key: "magnetReach", label: "Magnet reach (px)", min: 60, max: 600, step: 10 },
    ],
  },
  {
    title: "Jelly",
    controls: [
      { key: "jelly", label: "Jelliness (0 is solid)", min: 0, max: 1, step: 0.05 },
      { key: "jellySpeed", label: "Squeeze speed", min: 0.2, max: 4, step: 0.1 },
    ],
  },
];

// Set for the screen when the page loads; turning a phone or resizing afterwards keeps it.
let settings = defaultBallSettings();
const listeners = new Set<() => void>();
const clearers = new Set<() => void>();

export const ballSettings = {
  get: () => settings,
  set(next: BallSettings) {
    settings = next;
    listeners.forEach((listener) => listener());
  },
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
  /** Removes every ball from the page. */
  clear() {
    clearers.forEach((clearer) => clearer());
  },
  /** For the ball layer to say what clearing does. */
  onClear(clearer: () => void) {
    clearers.add(clearer);
    return () => {
      clearers.delete(clearer);
    };
  },
};
