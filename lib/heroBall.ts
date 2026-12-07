/**
 * Physics for the ball dropped into the home hero: gravity, bounces off the wordmark letters,
 * and a ledge (the card panel) it can settle on or roll off. Balls knock into each other and
 * pile up where they come to rest.
 * No DOM, units are CSS px and seconds.
 */

export type Point = [number, number];

export type Ledge = {
  left: number;
  right: number;
  top: number;
  bottom: number;
  radius: number;
  /**
   * The container is open at the top: a ball over it sinks in and bounces on its inner floor,
   * instead of resting on top.
   */
  open?: boolean;
  /**
   * When open, only this stretch of the top is: the rest is a lid balls rest on, and only a ball
   * over the gap drops in.
   */
  gap?: { left: number; right: number } | null;
};

export type Magnet = {
  x: number;
  y: number;
  /** Beyond this distance from the cursor a ball feels nothing, px. */
  reach: number;
  /** 1 is a pull of 4000 px/s² at the cursor itself. */
  strength: number;
};

/**
 * The cursor as a solid, round body. Balls can't pass through it: a moving cursor knocks them
 * aside with its own speed, and a still one is something they bump into and roll off.
 */
export type Pusher = {
  x: number;
  y: number;
  /** How fast the cursor is moving, px/s. */
  vx: number;
  vy: number;
  radius: number;
  /** Share of the cursor's speed it hands on: 1 is all of it. */
  strength: number;
};

export type World = {
  /** The ball stays between 0 and this. */
  width: number;
  /** Letter outlines the ball bounces off. */
  letters: Point[][];
  /** The panel below the hero. */
  ledge: Ledge | null;
  /** Bottom of the page. Only catches the ball once it has left the ledge behind. */
  floor: number;
  /** Downward acceleration, px/s². */
  gravity: number;
  /** Multiplies how much speed every bounce returns: 1 as tuned, 0 for none. */
  bounce: number;
  /** The cursor, drawing balls sideways towards it. Null when there is none or it is switched off. */
  magnet: Magnet | null;
  /** The cursor, pushing balls out of its way. Null when there is none or it is switched off. */
  pusher: Pusher | null;
  /** How soft the balls are, 0 to 1. Above 0, a ball wedged in a gap slowly squeezes through. */
  jelly: number;
  /** How fast that squeezing happens, as a multiple of the default. */
  jellySpeed: number;
};

/** A surface a ball is touching: its normal, and the seconds since last felt. */
export type Contact = { nx: number; ny: number; age: number };

export type Ball = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Its size at the moment: `baseRadius` less whatever it is squeezed by. */
  radius: number;
  baseRadius: number;
  /** How much it is squeezed, 0 to 1, and along which direction (radians). */
  squeeze: number;
  squeezeAngle: number;
  /** Bounces so far, and the hardest since last looked at: for the squash drawn on impact. */
  hits: number;
  hitSpeed: number;
  /** Outward normal (from the surface towards the ball) of that hardest bounce. */
  hitNx: number;
  hitNy: number;
  /** Pulled sideways hard enough by the magnet, or held up by the cursor, so it won't settle. */
  pulled: boolean;
  /**
   * Dropped from under the cursor: it falls through the cursor until it is clear of it, rather
   * than being shoved out sideways the moment it appears.
   */
  passCursor: boolean;
  /** It squeezed as far as it could without getting through, and won't try again. */
  gaveUp: boolean;
  /** Surfaces touched lately, by outward normal, to tell when it is pinched. */
  contacts: Contact[];
  /** Other balls touched lately, by outward normal: kept apart so they don't count for jelly. */
  ballContacts: Contact[];
  /** Gone over the side of the ledge: it now heads for the bottom of the page. */
  fallen: boolean;
  /** Sunk into the open panel: it stays within its inner walls and bounces on its floor. */
  inside: boolean;
  /** At rest: it stays exactly where it is until something hits it hard. */
  asleep: boolean;
  /**
   * Fixed in place, as a dot in the container's grid: asleep for good. Other balls bounce off
   * it, but nothing wakes it or throws it.
   */
  pinned: boolean;
  /** Where it was when it last moved, and how long ago. */
  rest: { x: number; y: number; time: number };
};

/** Gravity the physics was tuned with. */
export const GRAVITY = 2400;

/** Longest step the simulation takes, small enough that the ball can't pass through a shape. */
export const MAX_STEP = 1 / 600;

const MAX_SPEED = 2400;
/** Impacts slower than this don't bounce; the ball stays in contact and rolls. */
const REST_SPEED = 45;
/** Share of the speed along a surface kept on each bounce. */
const BOUNCE_GRIP = 0.96;
/** No bounce returns more than this share of the speed, whatever the setting. */
const MAX_BOUNCE = 0.95;
/** `World.bounce` for the step in progress. */
let bounceScale = 1;
const bounceOf = (bounce: number) => Math.min(MAX_BOUNCE, bounce * bounceScale);

type Material = {
  /** Share of the impact speed returned. */
  bounce: number;
  /** Slowing while rolling, px/s². */
  rolling: number;
};

const LETTER: Material = { bounce: 0.68, rolling: 90 };
const PANEL: Material = { bounce: 0.55, rolling: 90 };
const WALL_BOUNCE = 0.6;
const BALL_BOUNCE = 0.5;
/** Share of the contact force two moving balls can hold sideways. */
const BALL_FRICTION = 0.5;
/**
 * A ball resting on a sleeping one. The high grip is what lets them pile: it holds up to about
 * 38 degrees round from the top.
 */
const ON_BALL: Material = { bounce: 0.4, rolling: 1500 };
/** Impacts faster than this wake a sleeping ball and whatever is stacked on it. */
const WAKE_SPEED = 150;
/** Moving less than this for `SLEEP_SECONDS` puts a ball to sleep. */
const SLEEP_DISTANCE = 1.5;
const SLEEP_SECONDS = 0.4;
const FLOOR: Material = { bounce: 0.5, rolling: 220 };
/** The inside floor of the open panel: a livelier bounce than the page bottom. */
const INSIDE_FLOOR: Material = { bounce: 0.62, rolling: 160 };
/** The panel's padding: its inner walls and floor are this far in from its edge, px. */
export const CONTAINER_INSET = 8;

/** Notes a bounce so the ball can be drawn squashing; only the hardest since last read counts. */
function noteHit(ball: Ball, nx: number, ny: number, speed: number) {
  ball.hits++;
  if (speed > ball.hitSpeed) {
    ball.hitSpeed = speed;
    ball.hitNx = nx;
    ball.hitNy = ny;
  }
}

/** Turns the ball away from a surface with outward normal (nx, ny). */
function respond(ball: Ball, nx: number, ny: number, material: Material, dt: number) {
  const into = ball.vx * nx + ball.vy * ny;
  if (into >= 0) return;

  const alongX = ball.vx - into * nx;
  const alongY = ball.vy - into * ny;
  const speed = Math.hypot(alongX, alongY);

  if (-into > REST_SPEED) {
    noteHit(ball, nx, ny, -into);
    const out = -into * bounceOf(material.bounce);
    ball.vx = alongX * BOUNCE_GRIP + out * nx;
    ball.vy = alongY * BOUNCE_GRIP + out * ny;
    return;
  }

  const kept = speed > 0 ? Math.max(0, speed - material.rolling * dt) / speed : 0;
  ball.vx = alongX * kept;
  ball.vy = alongY * kept;
}

function closestOnSegment(x: number, y: number, a: Point, b: Point): Point {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const lengthSquared = dx * dx + dy * dy;
  const t = lengthSquared
    ? Math.min(1, Math.max(0, ((x - a[0]) * dx + (y - a[1]) * dy) / lengthSquared))
    : 0;
  return [a[0] + dx * t, a[1] + dy * t];
}

/** Whether a point lies inside a letter's solid parts: inside an odd number of its outlines. */
export function isInLetters(x: number, y: number, letters: Point[][]): boolean {
  return letters.filter((outline) => isInside(x, y, outline)).length % 2 === 1;
}

function isInside(x: number, y: number, outline: Point[]): boolean {
  let inside = false;
  for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
    const [xi, yi] = outline[i];
    const [xj, yj] = outline[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Notes a contact by its outward normal, updating one in much the same direction. */
function note(contacts: Contact[], nx: number, ny: number) {
  const same = contacts.find((c) => c.nx * nx + c.ny * ny > 0.98);
  if (same) {
    same.nx = nx;
    same.ny = ny;
    same.age = 0;
  } else if (contacts.length < 12) {
    contacts.push({ nx, ny, age: 0 });
  }
}

/** Notes a surface the ball is touching, by its outward normal. */
function touch(ball: Ball, nx: number, ny: number) {
  note(ball.contacts, nx, ny);
}

/** A resting ball only touches a surface on some steps, so contacts are remembered briefly. */
const CONTACT_MEMORY = 0.06;

function ageContacts(ball: Ball, dt: number) {
  for (const contact of ball.contacts) contact.age += dt;
  for (const contact of ball.ballContacts) contact.age += dt;
  ball.contacts = ball.contacts.filter((contact) => contact.age <= CONTACT_MEMORY);
  ball.ballContacts = ball.ballContacts.filter((contact) => contact.age <= CONTACT_MEMORY);
}

/** Pushes the ball out of a closed outline and bounces it. Returns whether they touched. */
function collide(ball: Ball, outline: Point[], material: Material, dt: number): boolean {
  const { radius } = ball;

  // Only happens if the page layout moved a shape onto the ball: put it back on the nearest edge.
  if (isInside(ball.x, ball.y, outline)) {
    let nearest: Point = outline[0];
    let distance = Infinity;
    for (let i = 0; i < outline.length; i++) {
      const point = closestOnSegment(ball.x, ball.y, outline[i], outline[(i + 1) % outline.length]);
      const d = Math.hypot(point[0] - ball.x, point[1] - ball.y);
      if (d < distance) {
        nearest = point;
        distance = d;
      }
    }
    const nx = distance ? (nearest[0] - ball.x) / distance : 0;
    const ny = distance ? (nearest[1] - ball.y) / distance : -1;
    ball.x = nearest[0] + nx * radius;
    ball.y = nearest[1] + ny * radius;
    respond(ball, nx, ny, material, dt);
    touch(ball, nx, ny);
    return true;
  }

  let touched = false;
  for (let i = 0; i < outline.length; i++) {
    const [px, py] = closestOnSegment(ball.x, ball.y, outline[i], outline[(i + 1) % outline.length]);
    const distance = Math.hypot(ball.x - px, ball.y - py);
    if (distance >= radius || distance === 0) continue;
    const nx = (ball.x - px) / distance;
    const ny = (ball.y - py) / distance;
    ball.x = px + nx * radius;
    ball.y = py + ny * radius;
    respond(ball, nx, ny, material, dt);
    touch(ball, nx, ny);
    touched = true;
  }
  return touched;
}

/** The panel's top edge with its rounded corners, carried far enough down to act as solid. */
/** A block with a flat top from `left` to `right`, its top corners rounded by these radii. */
function blockOutline(
  left: number,
  right: number,
  top: number,
  leftRadius: number,
  rightRadius: number,
): Point[] {
  const steps = 10;
  const corner = (cx: number, radius: number, from: number): Point[] =>
    Array.from({ length: steps + 1 }, (_, i) => {
      const angle = from + (i / steps) * (Math.PI / 2);
      return [cx + radius * Math.cos(angle), top + radius + radius * Math.sin(angle)];
    });
  return [
    [left, top + 4000],
    ...corner(left + leftRadius, leftRadius, Math.PI),
    ...corner(right - rightRadius, rightRadius, Math.PI * 1.5),
    [right, top + 4000],
  ];
}

export function ledgeOutline({ left, right, top, radius }: Ledge): Point[] {
  return blockOutline(left, right, top, radius, radius);
}

/** Corners of the lid at the edges of the gap: only just rounded, so balls don't roll in. */
const GAP_CORNER = 2;

/** The lid either side of an open ledge's gap. */
function lidOutlines({ left, right, top, radius, gap }: Ledge): Point[][] {
  if (!gap) return [];
  const lids: Point[][] = [];
  if (gap.left > left + radius) lids.push(blockOutline(left, gap.left, top, radius, GAP_CORNER));
  if (gap.right < right - radius) lids.push(blockOutline(gap.right, right, top, GAP_CORNER, radius));
  return lids;
}

export function createBall(x: number, y: number, vx: number, radius: number): Ball {
  return {
    x,
    y,
    vx,
    vy: 0,
    radius,
    baseRadius: radius,
    squeeze: 0,
    squeezeAngle: 0,
    gaveUp: false,
    pulled: false,
    passCursor: false,
    hits: 0,
    hitSpeed: 0,
    hitNx: 0,
    hitNy: -1,
    contacts: [],
    ballContacts: [],
    fallen: false,
    inside: false,
    asleep: false,
    pinned: false,
    rest: { x, y, time: 0 },
  };
}

/* ---------------------------------------------------------------------------
 * Jelly: a ball pressed on opposite sides shrinks, slowly, which lets it ooze through a gap
 * narrower than itself. It swells back once it is free.
 * ------------------------------------------------------------------------- */

/** The most a ball can be squeezed at full jelly: a gap 40% of its width is passable. */
const MAX_SQUEEZE = 0.6;
/** Squeezing per second at the default speed. */
const SQUEEZE_RATE = 0.3;
/** Swelling back per second once free. */
const RECOVER_RATE = 1.5;
/** Only a ball at rest squeezes; one still flying bounces off as usual. */
const SQUEEZE_SPEED = 120;
/**
 * A ball counts as cradled when two surfaces hold it up from either side, such as the corners
 * of a gap it sits over, or the sides of a notch: their normals lean opposite ways and point
 * up, and they are at least this far apart (cosine of the angle between them). Surfaces on
 * opposite sides, like the walls of a slot, count too.
 */
const CRADLE_COSINE = 0.5;
/** And each normal points at least this far upwards. */
const CRADLE_LIFT = 0.15;
/** Surfaces this nearly opposite pinch the ball however they are angled (a slot's walls). */
const OPPOSITE_COSINE = -0.6;

/** The direction the ball is squeezed along if it is cradled, else null. */
function cradleAngle(contacts: Contact[]): number | null {
  let tightest = CRADLE_COSINE;
  let angle: number | null = null;
  for (let i = 0; i < contacts.length; i++) {
    for (let j = i + 1; j < contacts.length; j++) {
      const { nx: ax, ny: ay } = contacts[i];
      const { nx: bx, ny: by } = contacts[j];
      const cosine = ax * bx + ay * by;
      // Held up from either side, or simply pressed from opposite sides.
      const held = ay < -CRADLE_LIFT && by < -CRADLE_LIFT && ax * bx < 0;
      if (!held && cosine > OPPOSITE_COSINE) continue;
      if (cosine < tightest) {
        tightest = cosine;
        angle = Math.atan2(ay - by, ax - bx);
      }
    }
  }
  return angle;
}

/**
 * Squeezes or swells a ball after a step. A ball that squeezes as far as it can without getting
 * through gives up, swells back and stays stuck until something wakes it. Returns whether it is
 * still changing shape, which keeps it from going to sleep.
 */
function updateSqueeze(ball: Ball, world: World, dt: number): boolean {
  const limit = world.jelly * MAX_SQUEEZE;
  const cradle = limit > 0 && !ball.gaveUp ? cradleAngle(ball.contacts) : null;
  const slow = Math.hypot(ball.vx, ball.vy) < SQUEEZE_SPEED;
  if (cradle !== null && slow) {
    ball.squeeze = Math.min(limit, ball.squeeze + SQUEEZE_RATE * world.jellySpeed * dt);
    ball.squeezeAngle = cradle;
    if (ball.squeeze >= limit) ball.gaveUp = true;
  } else if (cradle === null) {
    ball.squeeze = Math.max(0, Math.min(limit, ball.squeeze) - RECOVER_RATE * dt);
  }
  ball.radius = ball.baseRadius * (1 - ball.squeeze);
  return ball.squeeze > 0 || (cradle !== null && slow);
}

/** Wakes a ball, and any sleeping balls stacked on it. */
export function wakeBall(ball: Ball, balls: Ball[]) {
  if (ball.pinned) return;
  ball.asleep = false;
  ball.gaveUp = false;
  ball.rest.time = 0;
  for (const other of balls) {
    const above = other.y < ball.y - 2;
    const touching = Math.hypot(other.x - ball.x, other.y - ball.y) < ball.radius * 2 + 1;
    if (other.asleep && above && touching) wakeBall(other, balls);
  }
}

/** Fastest a jolt can leave a ball heading upwards, px/s. */
const MAX_JOLT_SPEED = 900;

/**
 * Throws a ball up by roughly `lift` px/s, as when the page is yanked from under it. Each ball
 * gets a slightly different share and some sideways speed, so they scatter and roll.
 */
export function joltBall(ball: Ball, lift: number) {
  if (ball.pinned) return;
  ball.vy = Math.max(-MAX_JOLT_SPEED, ball.vy - lift * (0.75 + Math.random() * 0.5));
  ball.vx += lift * (Math.random() - 0.5) * 0.5;
  ball.asleep = false;
  ball.gaveUp = false;
  ball.rest = { x: ball.x, y: ball.y, time: 0 };
}

/* ---------------------------------------------------------------------------
 * Toppling: a ball balanced on a single ball rolls off, as a real one would. Only something
 * else holding it, such as the ground, a letter, or a second ball or wall on the other side,
 * lets it stay. Without this, balls dropping one by one through the same gap build a tower.
 * ------------------------------------------------------------------------- */

/** A contact whose normal points up at least this much is holding the ball up. */
const SUPPORT_LIFT = 0.3;
/** A ball on top of another rolls off it with no grip, bouncing as it would on any ball. */
const ON_TOP: Material = { bounce: 0.4, rolling: 0 };
/** Resting this close to dead centre on a ball (the normal's upward part), it is nudged off. */
const DEAD_CENTRE = 0.995;
/** The nudge: a sideways speed, px/s, just enough to break the balance. */
const TOPPLE_NUDGE = 12;

/**
 * Whether the ball is held where it is by more than one ball beneath it: standing on the ground
 * or a letter, or wedged between contacts on opposite sides.
 */
function heldUp(ball: Ball): boolean {
  if (ball.contacts.some((c) => c.ny < -SUPPORT_LIFT)) return true;
  const all = [...ball.contacts, ...ball.ballContacts];
  for (let i = 0; i < all.length; i++) {
    for (let j = i + 1; j < all.length; j++) {
      if (all[i].nx * all[j].nx < 0) return true;
    }
  }
  return false;
}

/** The ball it sits on top of, when that is all that holds it up: its contact normal, or null. */
function balancedOn(ball: Ball): Contact | null {
  if (heldUp(ball)) return null;
  return ball.ballContacts.find((c) => c.ny < -SUPPORT_LIFT) ?? null;
}

/** Separates two touching balls of equal weight and shares their speed. */
function collideBalls(a: Ball, b: Ball, balls: Ball[], dt: number) {
  if (a.asleep && b.asleep) return;
  const distance = Math.hypot(b.x - a.x, b.y - a.y);
  const reach = a.radius + b.radius;
  if (distance >= reach) return;

  // From `a` towards `b`.
  const nx = distance ? (b.x - a.x) / distance : 0;
  const ny = distance ? (b.y - a.y) / distance : -1;

  if (a.asleep || b.asleep) {
    const [sleeper, other, side] = a.asleep ? [a, b, 1] : [b, a, -1];
    const impact = -side * (other.vx * nx + other.vy * ny);
    // A gentle touch treats the sleeper as solid, so it carries the weight without shifting.
    // A pinned ball never gives way, however hard it is hit.
    if (impact < WAKE_SPEED || sleeper.pinned) {
      other.x = sleeper.x + side * nx * reach;
      other.y = sleeper.y + side * ny * reach;
      note(other.ballContacts, side * nx, side * ny);
      // The grip that lets balls pile only holds a ball with more than this one beneath it.
      respond(other, side * nx, side * ny, heldUp(other) ? ON_BALL : ON_TOP, dt);
      return;
    }
    wakeBall(sleeper, balls);
  }

  note(a.ballContacts, -nx, -ny);
  note(b.ballContacts, nx, ny);
  const push = (reach - distance) / 2;
  a.x -= nx * push;
  a.y -= ny * push;
  b.x += nx * push;
  b.y += ny * push;

  const closing = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
  if (closing >= 0) return;
  const bounce = -closing > REST_SPEED ? bounceOf(BALL_BOUNCE) : 0;
  if (bounce) {
    noteHit(a, -nx, -ny, -closing / 2);
    noteHit(b, nx, ny, -closing / 2);
  }
  const impulse = (-(1 + bounce) * closing) / 2;
  a.vx -= impulse * nx;
  a.vy -= impulse * ny;
  b.vx += impulse * nx;
  b.vy += impulse * ny;

  // Friction: take out sideways sliding, as far as the force pressing them together allows.
  const sliding = (b.vx - a.vx) * -ny + (b.vy - a.vy) * nx;
  const limit = impulse * BALL_FRICTION;
  const grip = Math.max(-limit, Math.min(limit, sliding / 2));
  a.vx += grip * -ny;
  a.vy += grip * nx;
  b.vx -= grip * -ny;
  b.vy -= grip * nx;
}

/** Advances every ball by `dt`. Returns false once they are all asleep. */
export function stepBalls(balls: Ball[], world: World, dt: number): boolean {
  bounceScale = world.bounce;
  for (const ball of balls) {
    if (ball.asleep) continue;
    stepBall(ball, world, dt);
  }
  for (let i = 0; i < balls.length; i++) {
    for (let j = i + 1; j < balls.length; j++) collideBalls(balls[i], balls[j], balls, dt);
  }

  let awake = false;
  for (const ball of balls) {
    if (ball.asleep) continue;
    const squeezing = updateSqueeze(ball, world, dt);
    const balanced = balancedOn(ball);
    if (balanced && -balanced.ny > DEAD_CENTRE && Math.abs(ball.vx) < TOPPLE_NUDGE) {
      ball.vx += (Math.random() < 0.5 ? -1 : 1) * TOPPLE_NUDGE;
    }
    const { rest } = ball;
    if (Math.hypot(ball.x - rest.x, ball.y - rest.y) > SLEEP_DISTANCE) {
      ball.rest = { x: ball.x, y: ball.y, time: 0 };
    } else {
      rest.time += dt;
    }
    // A ball still squeezing through a gap moves too slowly to count as moving, but isn't at rest.
    if (ball.rest.time >= SLEEP_SECONDS && !squeezing && !ball.pulled && !balanced) {
      ball.asleep = true;
      ball.vx = 0;
      ball.vy = 0;
    } else {
      awake = true;
    }
  }
  return awake;
}

/* ---------------------------------------------------------------------------
 * Magnet: the cursor draws balls sideways, more strongly the closer they are, and slows them as
 * they arrive so they gather under it rather than swing past. It never lifts a ball: only the
 * horizontal part of the pull is used, so it drags balls along the surface they are on.
 * ------------------------------------------------------------------------- */

/** Pull at the cursor itself for a strength of 1, px/s². */
const MAGNET_PULL = 4000;
/** Slowing of sideways speed at the cursor itself, per second. */
const MAGNET_DRAG = 6;
/** A sideways pull above this keeps a ball from going to sleep, px/s². */
const MAGNET_HOLD = 150;

/** Where a ball is in the magnet's field: 0 outside it, 1 at the cursor. */
export function magnetField(ball: Ball, magnet: Magnet | null): number {
  if (!magnet || magnet.strength <= 0) return 0;
  return Math.max(0, 1 - Math.hypot(magnet.x - ball.x, magnet.y - ball.y) / magnet.reach);
}

function attract(ball: Ball, magnet: Magnet | null, dt: number) {
  const field = magnetField(ball, magnet);
  ball.pulled = false;
  if (!magnet || field === 0) return;
  const dx = magnet.x - ball.x;
  const dy = magnet.y - ball.y;
  const distance = Math.hypot(dx, dy);
  // Only the sideways part of the pull: straight above or below the cursor there is none.
  const pull = distance > 1 ? (dx / distance) * MAGNET_PULL * magnet.strength * field : 0;
  ball.pulled = Math.abs(pull) > MAGNET_HOLD;
  ball.vx += pull * dt;
  ball.vx *= Math.max(0, 1 - MAGNET_DRAG * field * dt);
}

/* ---------------------------------------------------------------------------
 * Pusher: the cursor is a solid round body. A ball it touches is moved out of it and takes on
 * the cursor's speed where they meet, so a quick swipe throws balls and a slow one nudges them.
 * ------------------------------------------------------------------------- */

/** Share of the closing speed a ball bounces off the cursor with. */
const CURSOR_BOUNCE = 0.15;
/** Fastest the cursor counts as moving, px/s, so a flick can't fire a ball off at any speed. */
const MAX_CURSOR_SPEED = 1800;

/** Whether a ball overlaps the cursor, or is within `margin` of it. */
export function touchesPusher(ball: Ball, pusher: Pusher | null, margin = 0): boolean {
  if (!pusher) return false;
  return Math.hypot(ball.x - pusher.x, ball.y - pusher.y) < ball.radius + pusher.radius + margin;
}

function pushAway(ball: Ball, pusher: Pusher | null) {
  if (!pusher) return;
  const dx = ball.x - pusher.x;
  const dy = ball.y - pusher.y;
  const distance = Math.hypot(dx, dy);
  const reach = ball.radius + pusher.radius;
  if (distance >= reach) {
    ball.passCursor = false;
    return;
  }
  if (ball.passCursor) return;

  // Out from the cursor's centre; straight up when right on it.
  const nx = distance ? dx / distance : 0;
  const ny = distance ? dy / distance : -1;
  ball.x = pusher.x + nx * reach;
  ball.y = pusher.y + ny * reach;
  ball.pulled = true;

  let pvx = pusher.vx * pusher.strength;
  let pvy = pusher.vy * pusher.strength;
  const cursorSpeed = Math.hypot(pvx, pvy);
  if (cursorSpeed > MAX_CURSOR_SPEED) {
    pvx *= MAX_CURSOR_SPEED / cursorSpeed;
    pvy *= MAX_CURSOR_SPEED / cursorSpeed;
  }
  // The cursor doesn't give way, so the ball alone takes the whole of the collision.
  const closing = (ball.vx - pvx) * nx + (ball.vy - pvy) * ny;
  if (closing >= 0) return;
  const bounce = -closing > REST_SPEED ? bounceOf(CURSOR_BOUNCE) : 0;
  if (bounce) noteHit(ball, nx, ny, -closing);
  ball.vx -= (1 + bounce) * closing * nx;
  ball.vy -= (1 + bounce) * closing * ny;
}

/** Moves one ball by `dt` (no more than `MAX_STEP`) and bounces it off the page. */
function stepBall(ball: Ball, world: World, dt: number) {
  const { radius } = ball;
  ageContacts(ball, dt);
  ball.vy += world.gravity * dt;
  attract(ball, world.magnet, dt);
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed > MAX_SPEED) {
    ball.vx *= MAX_SPEED / speed;
    ball.vy *= MAX_SPEED / speed;
  }
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;

  // Before the letters and walls, so they have the last word: the cursor can't shove a ball
  // into a letter or off the page.
  pushAway(ball, world.pusher);
  for (const letter of world.letters) collide(ball, letter, LETTER, dt);

  const { ledge } = world;
  // Walls: the screen edges and the page bottom, or (inside the open panel) its inner walls and
  // floor.
  let min = radius;
  let max = world.width - radius;
  let floor = world.floor;
  let floorMaterial = FLOOR;
  let onFloor = ball.fallen;

  if (ledge && updateInside(ball, ledge)) {
    min = ledge.left + CONTAINER_INSET + radius;
    max = ledge.right - CONTAINER_INSET - radius;
    floor = ledge.bottom - CONTAINER_INSET;
    floorMaterial = INSIDE_FLOOR;
    onFloor = true;
  } else {
    // Below the level of the ledge's top there's no way back onto it.
    if (!ledge || ball.y > ledge.top) ball.fallen = true;
    else if (!ledge.open && ball.y + radius >= ledge.top - 1) {
      collide(ball, ledgeOutline(ledge), PANEL, dt);
    } else if (ledge.gap && ball.y + radius >= ledge.top - 1) {
      for (const lid of lidOutlines(ledge)) collide(ball, lid, PANEL, dt);
    }
    onFloor = ball.fallen;

    // While falling past the panel, its side, where there's room.
    if (ball.fallen && ledge && ball.y > ledge.top + ledge.radius && ball.y < ledge.bottom) {
      if (ball.x < (ledge.left + ledge.right) / 2) max = Math.max(min, ledge.left - radius);
      else min = Math.min(max, ledge.right + radius);
    }
  }
  if (ball.x < min) {
    ball.x = min;
    if (ball.vx < 0) {
      noteHit(ball, 1, 0, -ball.vx);
      ball.vx *= -bounceOf(WALL_BOUNCE);
    }
    touch(ball, 1, 0);
  } else if (ball.x > max) {
    ball.x = max;
    if (ball.vx > 0) {
      noteHit(ball, -1, 0, ball.vx);
      ball.vx *= -bounceOf(WALL_BOUNCE);
    }
    touch(ball, -1, 0);
  }

  if (onFloor && ball.y + radius > floor) {
    ball.y = floor - radius;
    respond(ball, 0, -1, floorMaterial, dt);
    touch(ball, 0, -1);
  }
}

/**
 * Whether the ball is inside the open panel. A ball whose centre sinks past the top of an open
 * panel, between its inner walls, goes in; one that rises clear of the top comes out again.
 */
function updateInside(ball: Ball, ledge: Ledge): boolean {
  const { radius } = ball;
  if (!ball.inside) {
    const within = ledge.gap
      ? ball.x >= ledge.gap.left && ball.x <= ledge.gap.right
      : ball.x >= ledge.left + CONTAINER_INSET + radius &&
        ball.x <= ledge.right - CONTAINER_INSET - radius;
    if (ledge.open && within && ball.y >= ledge.top) ball.inside = true;
  } else if (ball.y + radius < ledge.top) {
    ball.inside = false;
    ball.fallen = false;
  }
  return ball.inside;
}

/* ---------------------------------------------------------------------------
 * Wordmark outlines, from the SVGs in public/images/home/hero-wordmark.
 * ------------------------------------------------------------------------- */

export type LetterShape = { width: number; height: number; outline: Point[] };

function cubic(from: Point, c1: Point, c2: Point, to: Point, steps = 24): Point[] {
  return Array.from({ length: steps }, (_, i) => {
    const t = (i + 1) / steps;
    const u = 1 - t;
    const at = (axis: 0 | 1) =>
      u * u * u * from[axis] +
      3 * u * u * t * c1[axis] +
      3 * u * t * t * c2[axis] +
      t * t * t * to[axis];
    return [at(0), at(1)];
  });
}

/** Outer edges only: the counters of the A and O are closed, so the ball can't reach them. */
export const LETTER_SHAPES: Record<"a" | "h" | "o" | "f", LetterShape> = {
  a: {
    width: 370.912,
    height: 375.2,
    outline: [
      [0, 375.2],
      [139.896, 0],
      [231.016, 0],
      [370.912, 375.2],
      [272.288, 375.2],
      [247.632, 303.912],
      [123.816, 303.912],
      [99.16, 375.2],
    ],
  },
  h: {
    width: 326.96,
    height: 375.2,
    outline: [
      [0, 0],
      [95.944, 0],
      [95.944, 142.576],
      [231.016, 142.576],
      [231.016, 0],
      [326.96, 0],
      [326.96, 375.2],
      [231.016, 375.2],
      [231.016, 224.048],
      [95.944, 224.048],
      [95.944, 375.2],
      [0, 375.2],
    ],
  },
  o: {
    width: 389.672,
    height: 383.776,
    outline: [
      ...cubic([195.64, 383.776], [83.08, 383.776], [0, 302.304], [0, 191.888]),
      ...cubic([0, 191.888], [0, 81.472], [83.08, 0], [195.64, 0]),
      ...cubic([195.64, 0], [307.128, 0], [389.672, 81.472], [389.672, 191.888]),
      ...cubic([389.672, 191.888], [389.672, 302.304], [307.128, 383.776], [195.64, 383.776]),
    ],
  },
  f: {
    width: 266.928,
    height: 375.2,
    outline: [
      [0, 0],
      [266.928, 0],
      [266.928, 81.472],
      [95.944, 81.472],
      [95.944, 141.504],
      [232.624, 141.504],
      [232.624, 222.976],
      [95.944, 222.976],
      [95.944, 375.2],
      [0, 375.2],
    ],
  },
};

/** Places a letter's outline into the box its image occupies on screen. */
export function placeLetter(
  shape: LetterShape,
  box: { left: number; top: number; width: number; height: number },
): Point[] {
  return shape.outline.map(([x, y]) => [
    box.left + (x / shape.width) * box.width,
    box.top + (y / shape.height) * box.height,
  ]);
}
