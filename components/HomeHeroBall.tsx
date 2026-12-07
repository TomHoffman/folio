"use client";

import { useEffect, useRef } from "react";
import { ballPlayback } from "@/lib/ballPlayback";
import { BALL_PALETTE, ballSettings } from "@/lib/ballSettings";
import { ballOutline, ballShape } from "@/lib/ballShape";
import {
  CONTAINER_INSET,
  createBall,
  isInLetters,
  joltBall,
  LETTER_SHAPES,
  magnetField,
  touchesPusher,
  MAX_STEP,
  placeLetter,
  stepBalls,
  wakeBall,
  type Ball,
  type World,
} from "@/lib/heroBall";
import styles from "./HomeHeroBall.module.css";
import { HERO_BALL_CLICK_EVENT } from "./HomeHeroCursor";

/** Corner radius of the panel the balls land on. */
const LEDGE_RADIUS = 24;
/** Gap between a button and a ball appearing below it (not used when balls start inside it). */
const SPAWN_GAP = 20;
/**
 * When the wordmark's fill has finished wiping in, from the first paint: the wipe's 0.2s hold
 * plus its 0.6s run in `HomeHeroWordmark.module.css`. The first ball is timed to reach the
 * letters then.
 */
const WIPE_END_MS = 800;
/** Scrolled less than this many pixels, balls on the panel still bounce off the letters. */
const PAGE_LETTERS_UNTIL = 40;
/** The panel opens, and balls sink in, once its top is within this share of the screen's top. */
const OPEN_AT = 0.15;
/** Fewest pixels between the button and the panel's top for a new ball to be launched. */
const LAUNCH_ROOM = 120;
/**
 * Balls in the container when the page loads (switched off for now; 50 was tried), and the most
 * seconds of physics to settle them.
 */
const CONTAINER_BALLS = 0;

/**
 * What balls do once the container opens (Figma "Website 2027" `6932:60339` for the grid):
 * - "compose": they all fall in. Ones over the grid drop down their column onto the bottom row,
 *   like Connect 4. Once they have landed, the lit dots rearrange themselves, one by one, into
 *   the block in the middle (`GRID_CENTRE`): those outside it switch off, those in its columns
 *   move up into it, and any it still lacks switch on. A first go at animating with the grid.
 * - "catch": they fall in and bounce about as usual, but one that passes close to a dot still to
 *   fill drops into place there.
 * - "columns": only the width of the grid in its middle is open. A ball that drops in falls
 *   straight down the column under it onto the dots already there, like Connect 4.
 * - "grid": the whole top is open. Balls bounce about inside until they come to rest, then hop
 *   into the grid, filling it from the bottom row up.
 * - "pile": they pile up on its floor.
 * Which slot each ball takes is the place to start for drawing pictures with it.
 */
const CONTAINER_FILL = "compose" as "compose" | "catch" | "columns" | "grid" | "pile";
/** In "compose", how long after the last ball lands the dots start to rearrange, ms. */
const COMPOSE_AFTER_MS = 1200;
/** Switching a dot off: how long it takes, and the gap before the next starts, ms. */
const SWITCH_OFF_MS = 260;
const SWITCH_OFF_STEP_MS = 70;
/** Moving a dot up into the block: when the first sets off, how long each takes, and the gap. */
const MOVE_UP_DELAY_MS = 300;
const MOVE_UP_MS = 520;
const MOVE_UP_STEP_MS = 150;
/** Switching on a dot the block still lacks: how long it takes, and the gap to the next. */
const SWITCH_ON_MS = 300;
const SWITCH_ON_STEP_MS = 150;
/** How close to an empty dot a ball has to pass to be caught by it, px. */
const CATCH_RADIUS = 11;
/** How long a caught ball takes to settle onto its dot, ms. */
const CATCH_MS = 160;
/** Grid dot size and spacing, px. */
const GRID_DOT = 13;
const GRID_PITCH = 23;
/** Dots across and down, fewer if the container is too small for them. */
const GRID_SIZE = 25;
/** How long a ball in the container has to have been at rest before it hops to the grid, s. */
const HOP_AFTER_REST = 0.15;
/** How long a ball takes to hop into its slot, ms, and how far it rises above its way, px. */
const HOP_MS = 420;
const HOP_RISE = 36;
/**
 * Which dots balls fill: "all" of them, or just the block of `GRID_CENTRE` x `GRID_CENTRE` in the
 * middle. A picture would be another set of dots.
 */
const GRID_TARGET = "centre" as "all" | "centre";
const GRID_CENTRE = 3;
/**
 * How long a ball dropping down a column takes to line up with it, s, at least: one steered to a
 * column further across moves at this speed, px/s.
 */
const COLUMN_ALIGN_S = 0.12;
const COLUMN_ALIGN_SPEED = 900;
/** How hard a ball lands in its slot, px/s: sets the squash it lands with. */
const HOP_LANDING = 500;
const SEED_SECONDS = 6;
/** Pause between a ball appearing and dropping. */
const DROP_DELAY_MS = 80;
/** Space between the balls of the first launch, which appear side by side, px. */
const BURST_GAP = 22;
/**
 * The first launch fans out: the middle balls drift at `BURST_DRIFT_INNER` times the usual
 * sideways speed, the outer ones at `BURST_DRIFT_OUTER` times, so they land further apart.
 */
const BURST_DRIFT_INNER = 0.5;
const BURST_DRIFT_OUTER = 2.2;
/** The first launch's balls start up to this many px lower than the usual spot, at random. */
const BURST_DROP_RANGE = 18;
/** Roughly the time between one ball of the first launch setting off and the next, ms. */
const BURST_STAGGER_MS = 220;
/** The slowest sideways drift a ball starts with, as a share of the fastest (the setting). */
const DRIFT_MIN_SHARE = 0.58;
/**
 * Inertia on scrolling up. Speeds are px/s of scroll: below `min` nothing moves, above `max` it
 * counts as `max`, and `share` of the speed goes into the balls (times the setting).
 */
const SCROLL_JOLT = { share: 0.22, min: 200, max: 5000, step: 150 };
/** How hard a click on the hero throws the balls, px/s: about a quick flick of the scroll wheel. */
const CLICK_LIFT = 500;
/** How hard the big jump throws every ball, px/s, at a strength of 1. Speeds are capped at 900. */
const BIG_JUMP_LIFT = 1000;
/** Only balls within this distance of a click are thrown, px. */
const CLICK_JOLT_RADIUS = 100;
/** Scroll events closer together than this belong to the same gesture. */
const GESTURE_GAP_MS = 150;
/** The stretch of scrolling the speed is measured over. */
const SPEED_WINDOW_MS = 100;

/**
 * How a bounce looks, drawn on top of the physics, which keeps every ball a circle. A hit
 * squashes the ball against the surface (`squash`, 1 is none), then a spring eases it back, past
 * round into a slight stretch, a couple of times. `squash` is the share of the ball's length lost
 * along the surface normal; the sideways bulge is half that.
 */
const SQUASH = {
  /** The most a hard hit flattens a ball, at a setting of 1. */
  peak: 0.4,
  /** Impacts below this speed (px/s) leave the ball round, and `full` flattens it completely. */
  min: 120,
  full: 1000,
  /** Spring, per second: stiff enough to be quick, loose enough to overshoot. */
  stiffness: 1100,
  damping: 17,
};

/** Seconds a fully pinched ball takes to ease towards a new outline (about 63% of the way). */
const OUTLINE_EASE = 0.09;

/**
 * What a hit leaves rippling round the edge of an organic ball: a 3-lobed and a 4-lobed
 * wobble, each a spring that is quicker and dies away sooner than the squash. `kick` is the
 * rate a full-strength hit starts them at (a share of the radius per second).
 */
const RIPPLES = {
  three: { stiffness: 3000, damping: 10, kick: 7 },
  four: { stiffness: 6400, damping: 14, kick: 7 },
};

/**
 * A ball lives in one of two frames. In the `hero` frame (the viewport) it is in the fixed hero:
 * it bounces off the letters, which do not move when the page scrolls, and sections scrolling up
 * cover it. Once it lands on the panel below the hero, or falls past it, it is in the `page`
 * frame: in page coordinates, resting on the panel and riding up with it, or falling down the
 * page to the bottom.
 */
type Frame = "hero" | "page";

type Worlds = { hero: World; page: World };

type Dropped = {
  ball: Ball;
  element: HTMLSpanElement;
  frame: Frame;
  /** False while it hangs below the button before its drop. */
  moving: boolean;
  /** Impact squash and its rate of change, with the normal it acts along. */
  squash: number;
  squashRate: number;
  squashNx: number;
  squashNy: number;
  /** How many of the ball's bounces have been drawn. */
  hitsSeen: number;
  /** Whether its first bounce has already made the other balls hop. */
  landed: boolean;
  /** The two ripples an impact leaves round its edge (3 and 4 lobes), and their rates. */
  ripple3: number;
  ripple4: number;
  rippleRate3: number;
  rippleRate4: number;
  /** Whether it is drawn as a blob, and the last blob drawn (to skip what hasn't changed). */
  blob: boolean;
  drawn: string;
  /** The outline last drawn (to ease from), and when. */
  outline: { xs: number[]; ys: number[] } | null;
  drawnAt: number;
  /** Its place in the container grid, row 0 at the bottom: on its way there, or pinned in it. */
  slot: Slot | null;
  /**
   * On its way to its slot: where it set off from, its size and falling speed then, and when,
   * ms.
   */
  hop: { x: number; y: number; radius: number; vy: number; start: number } | null;
  /** A scripted change to a grid dot: moving, or switching on or off. */
  tween: Tween | null;
};

/** A grid dot's place, size and opacity. */
type DotState = { x: number; y: number; radius: number; opacity: number };

/**
 * Takes a dot from one state to another, from `start` (ms, on the animation frame clock) for
 * `ms`. It holds at `from` until then. When it ends the dot is pinned there, or taken away.
 */
type Tween = { from: DotState; to: DotState; start: number; ms: number; end: "pin" | "remove" };

type Slot = { row: number; col: number };

/** The container grid, in page frame coordinates: the centre of the bottom-left dot. */
type Grid = { x: number; y: number; cols: number; rows: number };

/**
 * Balls that drop from the hero's pause/play button, bounce off the wordmark and come to rest where they
 * land: in a letter, on the panel below, over its side at the bottom of the page, or on top of
 * each other. A few launch together on load, then one every few seconds until the button pauses
 * them, and not while the hero is scrolled out of view; balls already on their way carry on.
 * With reduced motion it starts paused. Scrolling up jolts them: the quicker the scroll, the
 * higher they jump. So does clicking anywhere in the hero (other than its button), which also
 * drops a new ball where it was clicked. The cursor is solid: balls can't pass through it, and
 * it knocks aside the ones it runs into (the "Push" setting). It can also act as a light magnet
 * (off by default: the "Magnet pull" setting), dragging balls left or right towards it, never up.
 *
 * It finds what it interacts with by data attributes: `data-ball-origin` (the button),
 * `data-ball-letter` (a key of `LETTER_SHAPES`) and `data-ball-ledge`. Size, frequency, gravity
 * and the rest come from `ballSettings`, and are read as they change.
 */
export function HomeHeroBall() {
  const layerRef = useRef<HTMLDivElement>(null);
  const heroLayerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    /** Balls in the page frame: scrolls with the page, above the sections that cover the hero. */
    const layer = layerRef.current;
    /** Balls in the hero frame: fixed to the viewport, under those sections. */
    const heroLayer = heroLayerRef.current;
    const root = layer?.parentElement;
    if (!layer || !heroLayer || !root) return;
    const button = root.querySelector("[data-ball-origin]");

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const balls: Dropped[] = [];
    /** The mouse, in viewport coordinates. Null when it is outside the page or this is touch. */
    let pointer: { x: number; y: number } | null = null;
    /**
     * Where the mouse was at the last animation frame, so each frame can sweep the cursor from
     * there to where it is now: a quick swipe then hits the balls along its path, instead of
     * jumping over them.
     */
    let pointerFrom: { x: number; y: number } | null = null;
    /** How fast the mouse moved over the last frame, px/s. */
    let cursorVelocity = { x: 0, y: 0 };
    let world: Worlds | null = null;
    let frame = 0;
    let previousTime = 0;
    let cancelled = false;
    let launcher = 0;
    const timers = new Set<number>();
    const later = (task: () => void, delay: number) => {
      const timer = window.setTimeout(() => {
        timers.delete(timer);
        task();
      }, delay);
      timers.add(timer);
    };

    /**
     * The two worlds. The hero's: the letters in viewport coordinates (they stay put as the page
     * scrolls), with no panel. The page's: the panel and the bottom of the page, in coordinates
     * relative to the page layer so they scroll with it, with no letters.
     */
    const measure = (): Worlds => {
      const origin = layer.getBoundingClientRect();
      const relative = (node: Element) => {
        const box = node.getBoundingClientRect();
        return {
          left: box.left - origin.left,
          top: box.top - origin.top,
          width: box.width,
          height: box.height,
        };
      };
      const letters = Array.from(root.querySelectorAll<HTMLElement>("[data-ball-letter]")).map(
        (node) =>
          placeLetter(
            LETTER_SHAPES[node.dataset.ballLetter as keyof typeof LETTER_SHAPES],
            node.getBoundingClientRect(),
          ),
      );
      const panel = root.querySelector("[data-ball-ledge]");
      const box = panel ? relative(panel) : null;
      const settings = ballSettings.get();
      const magnet = (x: number, y: number) =>
        pointer && !reducedMotion && settings.magnet > 0
          ? { x, y, reach: settings.magnetReach, strength: settings.magnet }
          : null;
      const pusher = (x: number, y: number) =>
        pointer && !reducedMotion && settings.cursorPush > 0
          ? {
              x,
              y,
              vx: cursorVelocity.x,
              vy: cursorVelocity.y,
              radius: settings.cursorSize / 2,
              strength: settings.cursorPush,
            }
          : null;
      const shared = {
        width: document.documentElement.clientWidth,
        gravity: settings.gravity,
        bounce: settings.bounce,
        jelly: settings.jelly,
        jellySpeed: settings.jellySpeed,
      };
      return {
        hero: {
          ...shared,
          letters,
          ledge: null,
          // Nothing catches a ball here: it passes on to the page frame before it gets that far.
          floor: 1e7,
          magnet: pointer ? magnet(pointer.x, pointer.y) : null,
          pusher: pointer ? pusher(pointer.x, pointer.y) : null,
        },
        page: {
          ...shared,
          // With the page at the top, balls piled on the panel are held out of the letters too,
          // as they were before the wordmark was fixed. They are in page coordinates, so these
          // are the letters where they stand at the top. Further down, the panel is covering
          // them, and balls riding up on it are free of them.
          letters: window.scrollY < PAGE_LETTERS_UNTIL ? letters : [],
          ledge: box
            ? {
                left: box.left,
                right: box.left + box.width,
                top: box.top,
                bottom: box.top + box.height,
                radius: LEDGE_RADIUS,
                // Once the panel is nearly at the top of the screen, balls sink in.
                open: box.top + origin.top <= window.innerHeight * OPEN_AT,
              }
            : null,
          // The body, not the scroll height, which the balls themselves could stretch.
          floor: document.body.getBoundingClientRect().bottom - origin.top,
          magnet: pointer ? magnet(pointer.x - origin.left, pointer.y - origin.top) : null,
          pusher: pointer ? pusher(pointer.x - origin.left, pointer.y - origin.top) : null,
        },
      };
    };

    const draw = (item: Dropped) => {
      const { ball, element, squash, squashNx, squashNy } = item;
      // Never past the page bottom, even by a nudge from another ball: it would add scroll.
      const floor = world ? world[item.frame].floor : Infinity;
      const y = Math.min(ball.y, floor - ball.radius);

      const deformed =
        Math.abs(squash) > 0.002 ||
        Math.abs(item.ripple3) > 0.002 ||
        Math.abs(item.ripple4) > 0.002 ||
        ball.squeeze > 0;
      if (ballSettings.get().organic) {
        if (!deformed) {
          if (item.blob) restoreCircle(item);
          element.style.translate = `${ball.x - ball.baseRadius}px ${y - ball.baseRadius}px`;
          return;
        }
        const outline = ballOutline({
          baseRadius: ball.baseRadius,
          radius: ball.radius,
          squeeze: ball.squeeze,
          squeezeAngle: ball.squeezeAngle,
          contacts: ball.contacts,
          squash,
          squashNx,
          squashNy,
          ripple3: item.ripple3,
          ripple4: item.ripple4,
          time: performance.now() / 1000,
          floorGap: floor - y,
        });
        settle(item, outline);
        const shape = ballShape(outline);
        item.blob = true;
        element.style.transform = "";
        element.style.borderRadius = "0";
        element.style.translate = `${ball.x + shape.left}px ${y + shape.top}px`;
        element.style.width = `${shape.width}px`;
        element.style.height = `${shape.height}px`;
        if (item.drawn !== shape.path) {
          item.drawn = shape.path;
          element.style.clipPath = shape.path;
        }
        return;
      }

      if (item.blob) restoreCircle(item);
      element.style.translate = `${ball.x - ball.baseRadius}px ${y - ball.baseRadius}px`;
      const parts: string[] = [];
      if (Math.abs(squash) > 0.002) {
        // Flattened against the surface, which it stays on: shifted by the half it lost.
        const shift = squash * ball.baseRadius;
        parts.push(
          `translate(${-squashNx * shift}px, ${-squashNy * shift}px)`,
          `rotate(${Math.atan2(squashNy, squashNx)}rad)`,
          `scale(${1 - squash}, ${1 + squash * 0.5})`,
        );
      }
      // Squeezed along the pinch, and bulging a little the other way.
      if (ball.squeeze) {
        parts.push(
          `rotate(${ball.squeezeAngle}rad) scale(${1 - ball.squeeze}, ${1 + ball.squeeze * 0.4})`,
        );
      }
      element.style.transform = parts.join(" ");
    };

    /**
     * A pinched ball's outline eases towards where it is going rather than jumping there, so the
     * quick flicker of what it touches (contacts come and go from one frame to the next) doesn't
     * make it shiver; it also makes it feel thick and slow. Frames are skipped over for a ball
     * that isn't pinched, which follows its springs directly.
     */
    const settle = (item: Dropped, outline: { xs: number[]; ys: number[] }) => {
      const now = performance.now();
      const seconds = Math.min(0.05, (now - item.drawnAt) / 1000);
      item.drawnAt = now;
      const previous = item.outline;
      const follow = item.ball.squeeze > 0 ? Math.min(1, item.ball.squeeze / 0.05) : 0;
      const ease = follow > 0 ? 1 - Math.exp(-seconds / (OUTLINE_EASE * follow)) : 1;
      if (previous && ease < 1 && previous.xs.length === outline.xs.length) {
        for (let k = 0; k < outline.xs.length; k++) {
          outline.xs[k] = previous.xs[k] + (outline.xs[k] - previous.xs[k]) * ease;
          outline.ys[k] = previous.ys[k] + (outline.ys[k] - previous.ys[k]) * ease;
        }
      }
      item.outline = { xs: outline.xs.slice(), ys: outline.ys.slice() };
    };

    /** Back to a plain round ball, as the element starts out. */
    const restoreCircle = (item: Dropped) => {
      const size = `${item.ball.baseRadius * 2}px`;
      item.blob = false;
      item.drawn = "";
      item.outline = null;
      item.element.style.width = size;
      item.element.style.height = size;
      item.element.style.borderRadius = "";
      item.element.style.clipPath = "";
    };

    const dropping = () =>
      balls.filter((item) => item.moving && !item.hop && !item.tween).map((item) => item.ball);

    /** Re-reads the page, carrying sleeping balls along if the layout moved under them. */
    const refresh = () => {
      const next = measure();
      if (world) {
        for (const { ball, frame: where, slot } of balls) {
          // Grid balls are put back in their slots below.
          if (slot) continue;
          const before = world[where];
          const now = next[where];
          if (now.width !== before.width) {
            ball.x *= now.width / before.width;
            ball.asleep = false;
            ball.rest.time = 0;
          }
          if (!ball.asleep || where === "hero") continue;
          const shift =
            ball.inside && now.ledge && before.ledge
              ? now.ledge.bottom - before.ledge.bottom
              : ball.fallen
                ? now.floor - before.floor
                : now.ledge && before.ledge
                  ? now.ledge.top - before.ledge.top
                  : 0;
          ball.y += shift;
          ball.rest.y += shift;
        }
      }
      // The panel has just opened: balls resting on it wake, and fall in.
      if (world && next.page.ledge?.open && !world.page.ledge?.open) {
        for (const { ball, frame: where } of balls) {
          if (where === "page" && !ball.inside) {
            ball.asleep = false;
            ball.rest.time = 0;
          }
        }
      }
      world = next;
      grid = measureGrid();
      placeInGrid();
      // Once the dots have been rearranged, the container shuts.
      if (CONTAINER_FILL === "compose" && composed && next.page.ledge) next.page.ledge.open = false;
      // Only the grid's width of the top opens, while it has dots left to fill. A ball dropping
      // in over a column with nothing to fill is steered across to the nearest one that has.
      if (CONTAINER_FILL === "columns" && next.page.ledge && grid) {
        next.page.ledge.gap = !freeTargets().length
          ? { left: 0, right: 0 }
          : {
              left: grid.x - GRID_PITCH / 2,
              right: grid.x + (grid.cols - 1) * GRID_PITCH + GRID_PITCH / 2,
            };
      }
      return next;
    };

    /* -----------------------------------------------------------------------
     * The container grid. Its empty dots are drawn by `[data-ball-grid]` in the container; a ball
     * that bounces in hops into a free one and stays there as a lit dot.
     * --------------------------------------------------------------------- */

    const gridElement = root.querySelector<HTMLElement>("[data-ball-grid]");
    let grid: Grid | null = null;
    /** The grid element's last placement, to skip writing styles that haven't changed. */
    let gridPlaced = "";

    /** Fits the grid in the middle of the container, and lines the drawn dots up with it. */
    const measureGrid = (): Grid | null => {
      const host = gridElement?.parentElement;
      if (CONTAINER_FILL === "pile" || !gridElement || !host) return null;
      const origin = layer.getBoundingClientRect();
      const box = host.getBoundingClientRect();
      // At least a gap's margin all round.
      const margin = GRID_PITCH - GRID_DOT;
      const count = (size: number) =>
        Math.max(0, Math.min(GRID_SIZE, Math.floor((size - 2 * margin - GRID_DOT) / GRID_PITCH) + 1));
      const cols = count(box.width);
      const rows = count(box.height);
      const width = cols ? (cols - 1) * GRID_PITCH + GRID_DOT : 0;
      const height = rows ? (rows - 1) * GRID_PITCH + GRID_DOT : 0;
      const left = Math.round((box.width - width) / 2);
      const top = Math.round((box.height - height) / 2);
      const placed = `${left} ${top} ${width} ${height}`;
      if (placed !== gridPlaced) {
        gridPlaced = placed;
        Object.assign(gridElement.style, {
          left: `${left}px`,
          top: `${top}px`,
          width: `${width}px`,
          height: `${height}px`,
        });
        gridElement.dataset.on = "";
      }
      return {
        x: box.left - origin.left + left + GRID_DOT / 2,
        y: box.top - origin.top + top + height - GRID_DOT / 2,
        cols,
        rows,
      };
    };

    const slotPoint = (slot: Slot, on: Grid) => ({
      x: on.x + slot.col * GRID_PITCH,
      y: on.y - slot.row * GRID_PITCH,
    });

    /** Whether balls fill this dot, by `GRID_TARGET`. */
    const isTarget = (slot: Slot, on: Grid) => {
      if (GRID_TARGET === "all") return true;
      const near = (index: number, count: number) =>
        Math.abs(index - Math.floor(count / 2)) <= Math.floor(GRID_CENTRE / 2);
      return near(slot.col, on.cols) && near(slot.row, on.rows);
    };

    /** The dots still to fill, lowest row first. */
    const freeTargets = (): Slot[] => {
      if (!grid) return [];
      const taken = new Set(
        balls.filter((item) => item.slot).map(({ slot }) => `${slot!.row},${slot!.col}`),
      );
      const free: Slot[] = [];
      for (let row = 0; row < grid.rows; row++) {
        for (let col = 0; col < grid.cols; col++) {
          const slot = { row, col };
          if (!taken.has(`${row},${col}`) && isTarget(slot, grid)) free.push(slot);
        }
      }
      return free;
    };

    /**
     * The slot a ball dropped in at `x` falls to: the lowest dot still to fill in the column under
     * it, or in the nearest column with one if that column is done.
     */
    const pickColumnSlot = (x: number): Slot | null => {
      if (!grid) return null;
      let best: Slot | null = null;
      let distance = Infinity;
      // Lowest row first, so the first free dot found in a column is its lowest.
      for (const slot of freeTargets()) {
        const d = Math.abs(grid.x + slot.col * GRID_PITCH - x);
        if (d < distance) {
          distance = d;
          best = slot;
        }
      }
      return best;
    };

    /** The free slot for a ball at `x`: in the lowest row with room, the column nearest it. */
    const pickSlot = (x: number): Slot | null => {
      if (!grid) return null;
      const free = freeTargets();
      if (!free.length) return null;
      const row = free[0].row;
      let best: Slot | null = null;
      let distance = Infinity;
      for (const slot of free) {
        if (slot.row !== row) break;
        const d = Math.abs(grid.x + slot.col * GRID_PITCH - x);
        if (d < distance) {
          distance = d;
          best = slot;
        }
      }
      return best;
    };

    /** Lets go of a ball's slot, and it falls like any other. */
    const unpin = (item: Dropped) => {
      item.slot = null;
      item.hop = null;
      item.ball.pinned = false;
      wakeBall(item.ball, []);
    };

    /** Keeps pinned balls on their dots as the layout changes; any the grid has lost fall. */
    const placeInGrid = () => {
      for (const item of balls) {
        if (!item.slot || item.hop || item.tween) continue;
        if (!grid || item.slot.row >= grid.rows || item.slot.col >= grid.cols) {
          unpin(item);
          continue;
        }
        const { x, y } = slotPoint(item.slot, grid);
        const { ball } = item;
        ball.x = x;
        ball.y = y;
        ball.rest = { x, y, time: 0 };
        ball.asleep = true;
      }
    };

    /** Sets a ball's size, as it shrinks or grows to the size of a dot. */
    const resize = (item: Dropped, radius: number) => {
      item.ball.radius = item.ball.baseRadius = radius;
      if (!item.blob) item.element.style.width = item.element.style.height = `${radius * 2}px`;
    };

    /**
     * A ball that has sunk into the container bounces about as usual; once it has come to rest
     * there, it sets off for a free slot.
     */
    const startHops = (time: number) => {
      if (!grid || CONTAINER_FILL === "catch") return;
      for (const item of balls) {
        const { ball } = item;
        if (item.frame !== "page" || !item.moving || item.slot || !ball.inside) continue;
        const columns = CONTAINER_FILL === "columns" || CONTAINER_FILL === "compose";
        // Down a column the moment it drops in; otherwise once it has come to rest.
        if (!columns && !ball.asleep && ball.rest.time < HOP_AFTER_REST) continue;
        const slot =
          CONTAINER_FILL === "compose"
            ? composed
              ? null
              : slotUnder(ball.x, ball.y)
            : columns
              ? pickColumnSlot(ball.x)
              : pickSlot(ball.x);
        if (!slot) continue;
        item.slot = slot;
        item.hop = {
          x: ball.x,
          y: ball.y,
          radius: ball.baseRadius,
          vy: Math.max(0, ball.vy),
          start: time,
        };
        ball.vx = ball.vy = 0;
        // Anything resting on it is left to fall.
        wakeBall(ball, dropping());
      }
    };

    /**
     * A ball in the container passing close to a dot still to fill is caught by it. Checked after
     * every physics step, as a falling ball moves further than that between frames. `free` is
     * the dots still to fill; caught ones are taken out.
     */
    const catchBalls = (free: Slot[], time: number) => {
      if (!grid || !free.length) return;
      for (const item of balls) {
        const { ball } = item;
        if (item.frame !== "page" || !item.moving || item.slot || !ball.inside) continue;
        const index = free.findIndex((slot) => {
          const { x, y } = slotPoint(slot, grid!);
          return Math.hypot(ball.x - x, ball.y - y) < CATCH_RADIUS;
        });
        if (index < 0) continue;
        item.slot = free[index];
        free.splice(index, 1);
        item.hop = { x: ball.x, y: ball.y, radius: ball.baseRadius, vy: 0, start: time };
        ball.vx = ball.vy = 0;
        wakeBall(ball, dropping());
      }
    };

    /** Moves balls along their hops; those that arrive are pinned. Returns whether any are left. */
    const advanceHops = (time: number): boolean => {
      let active = false;
      for (const item of balls) {
        const { hop, slot, ball } = item;
        if (!hop || !slot || !grid) continue;
        const to = slotPoint(slot, grid);
        let t: number;
        if (CONTAINER_FILL === "catch") {
          // A short, quick ease onto the dot.
          t = reducedMotion ? 1 : Math.min(1, (time - hop.start) / CATCH_MS);
          const eased = 1 - (1 - t) ** 3;
          ball.x = hop.x + (to.x - hop.x) * eased;
          ball.y = hop.y + (to.y - hop.y) * eased;
          resize(item, hop.radius + (GRID_DOT / 2 - hop.radius) * eased);
        } else if (CONTAINER_FILL === "columns" || CONTAINER_FILL === "compose") {
          // Falls under gravity, drawn into line with its column as it goes.
          const seconds = (time - hop.start) / 1000;
          const fallen = hop.vy * seconds + 0.5 * ballSettings.get().gravity * seconds * seconds;
          t = reducedMotion || hop.y + fallen >= to.y ? 1 : 0;
          // Further to go across takes longer, so it glides over rather than jumps.
          const across = Math.max(COLUMN_ALIGN_S, Math.abs(to.x - hop.x) / COLUMN_ALIGN_SPEED);
          const line = Math.min(1, seconds / across);
          const eased = 1 - (1 - line) * (1 - line);
          ball.x = hop.x + (to.x - hop.x) * eased;
          ball.y = Math.min(to.y, hop.y + fallen);
          resize(item, hop.radius + (GRID_DOT / 2 - hop.radius) * eased);
        } else {
          t = reducedMotion ? 1 : Math.min(1, (time - hop.start) / HOP_MS);
          // An arc through a point above both ends: a quadratic curve, eased out as it lands.
          const eased = 1 - (1 - t) * (1 - t);
          const peak = Math.min(hop.y, to.y) - HOP_RISE;
          const control = { x: (hop.x + to.x) / 2, y: 2 * peak - (hop.y + to.y) / 2 };
          const u = 1 - eased;
          ball.x = u * u * hop.x + 2 * u * eased * control.x + eased * eased * to.x;
          ball.y = u * u * hop.y + 2 * u * eased * control.y + eased * eased * to.y;
          resize(item, hop.radius + (GRID_DOT / 2 - hop.radius) * eased);
        }
        if (t < 1) {
          active = true;
          continue;
        }
        ball.x = to.x;
        ball.y = to.y;
        resize(item, GRID_DOT / 2);
        item.hop = null;
        ball.pinned = true;
        ball.asleep = true;
        ball.inside = true;
        ball.squeeze = 0;
        ball.contacts = [];
        ball.ballContacts = [];
        ball.rest = { x: to.x, y: to.y, time: 0 };
        // Lands with a small squash, as on any bounce.
        ball.hits++;
        ball.hitSpeed = HOP_LANDING;
        ball.hitNx = 0;
        ball.hitNy = -1;
        active = true;
        if (CONTAINER_FILL === "compose") composeLater();
      }
      return active;
    };

    /* -----------------------------------------------------------------------
     * Composing: once the balls have landed in the grid, the lit dots rearrange themselves into
     * the block in its middle, one by one.
     * --------------------------------------------------------------------- */

    /** Whether the dots have been rearranged: from then on the container stays shut. */
    let composed = false;
    /** When the last ball landed in the grid, ms. */
    let lastLanding = 0;

    /**
     * The slot straight under a ball at (x, y) in "compose": on top of the dots in that column, if
     * the ball is over the grid, above them, and the column has room.
     */
    const slotUnder = (x: number, y: number): Slot | null => {
      if (!grid) return null;
      const col = Math.round((x - grid.x) / GRID_PITCH);
      if (col < 0 || col >= grid.cols) return null;
      let row = 0;
      for (const { slot } of balls) {
        if (slot && slot.col === col) row = Math.max(row, slot.row + 1);
      }
      if (row >= grid.rows) return null;
      const slot = { row, col };
      // Not one already below the stack, rolling in from beside it.
      return y <= slotPoint(slot, grid).y ? slot : null;
    };

    /** Rearranges the dots once no ball has landed for a moment. */
    const composeLater = () => {
      lastLanding = performance.now();
      later(() => {
        const quiet = performance.now() - lastLanding >= COMPOSE_AFTER_MS - 1;
        if (!composed && quiet && !balls.some((item) => item.hop)) compose();
      }, COMPOSE_AFTER_MS);
    };

    /** Sets a dot changing from `from` to `to`, starting at `start`. */
    const tweenDot = (
      item: Dropped,
      to: Partial<DotState>,
      start: number,
      ms: number,
      end: Tween["end"],
    ) => {
      const { ball } = item;
      const from = {
        x: ball.x,
        y: ball.y,
        radius: ball.baseRadius,
        opacity: Number(item.element.style.opacity || 1),
      };
      item.tween = { from, to: { ...from, ...to }, start, ms, end };
    };

    const compose = () => {
      if (!grid) return;
      const on = grid;
      composed = true;
      const now = performance.now();
      const half = Math.floor(GRID_CENTRE / 2);
      const middle = { col: Math.floor(on.cols / 2), row: Math.floor(on.rows / 2) };
      const lit = balls.filter((item) => item.slot && !item.hop && !item.tween);
      const key = ({ row, col }: Slot) => `${row},${col}`;

      // Dots in the block's columns move up into it, lowest first, as far as it has room.
      const moves: { item: Dropped; to: Slot }[] = [];
      const off: Dropped[] = [];
      for (let col = middle.col - half; col <= middle.col + half; col++) {
        lit
          .filter((item) => item.slot!.col === col)
          .sort((a, b) => a.slot!.row - b.slot!.row)
          .forEach((item, k) => {
            if (k < GRID_CENTRE) moves.push({ item, to: { col, row: middle.row - half + k } });
            else off.push(item);
          });
      }
      // The rest switch off, the furthest from the middle first.
      for (const item of lit) {
        if (Math.abs(item.slot!.col - middle.col) > half) off.push(item);
      }
      const away = (item: Dropped) =>
        Math.hypot(item.slot!.col - middle.col, item.slot!.row - middle.row);
      off.sort((a, b) => away(b) - away(a));
      off.forEach((item, i) => {
        tweenDot(item, { opacity: 0 }, now + i * SWITCH_OFF_STEP_MS, SWITCH_OFF_MS, "remove");
      });

      moves.sort((a, b) => a.to.row - b.to.row || a.to.col - b.to.col);
      moves.forEach(({ item, to }, i) => {
        item.slot = to;
        const { x, y } = slotPoint(to, on);
        tweenDot(item, { x, y }, now + MOVE_UP_DELAY_MS + i * MOVE_UP_STEP_MS, MOVE_UP_MS, "pin");
      });

      // Then any of the block still missing switch on.
      const filled = new Set(moves.map(({ to }) => key(to)));
      const onAt = now + MOVE_UP_DELAY_MS + moves.length * MOVE_UP_STEP_MS + MOVE_UP_MS / 2;
      let switched = 0;
      for (let row = middle.row - half; row <= middle.row + half; row++) {
        for (let col = middle.col - half; col <= middle.col + half; col++) {
          const slot = { row, col };
          if (filled.has(key(slot))) continue;
          const { x, y } = slotPoint(slot, on);
          const ball = createBall(x, y, 0, GRID_DOT / 2);
          Object.assign(ball, { pinned: true, asleep: true, inside: true });
          const item = makeItem(ball, GRID_DOT / 2, "page", layer);
          item.moving = true;
          item.slot = slot;
          item.element.style.opacity = "0";
          balls.push(item);
          tweenDot(
            item,
            { opacity: 1 },
            onAt + switched * SWITCH_ON_STEP_MS,
            SWITCH_ON_MS,
            "pin",
          );
          // Grows in from small as it lights up.
          item.tween!.from.radius = GRID_DOT / 4;
          switched++;
        }
      }
      wake();
    };

    /** Plays the dots' scripted changes. Returns whether any are still to finish. */
    const advanceTweens = (time: number): boolean => {
      let active = false;
      for (let i = balls.length - 1; i >= 0; i--) {
        const item = balls[i];
        const { tween, ball, element } = item;
        if (!tween) continue;
        const t = reducedMotion ? 1 : Math.min(1, Math.max(0, (time - tween.start) / tween.ms));
        // Eased in and out, so a dot sets off and arrives gently.
        const eased = t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;
        const { from, to } = tween;
        ball.x = from.x + (to.x - from.x) * eased;
        ball.y = from.y + (to.y - from.y) * eased;
        resize(item, from.radius + (to.radius - from.radius) * eased);
        element.style.opacity = String(from.opacity + (to.opacity - from.opacity) * eased);
        if (t < 1) {
          active = true;
          continue;
        }
        item.tween = null;
        if (tween.end === "remove") {
          element.remove();
          balls.splice(i, 1);
          continue;
        }
        element.style.opacity = "";
        ball.rest = { x: ball.x, y: ball.y, time: 0 };
      }
      return active;
    };

    /** Draws new bounces as a squash and lets the spring ease each ball back. */
    const springs = (seconds: number): boolean => {
      const intensity = ballSettings.get().squash;
      let active = false;
      for (const item of balls) {
        const { ball } = item;
        if (ball.hits !== item.hitsSeen) {
          item.hitsSeen = ball.hits;
          // The first real bounce of a new ball makes every other ball hop.
          const { landingJump } = ballSettings.get();
          if (!item.landed && item.moving && ball.hitSpeed >= SQUASH.min) {
            item.landed = true;
            if (!reducedMotion && landingJump) {
              for (const other of balls) {
                if (other !== item && other.moving) joltBall(other.ball, CLICK_LIFT * landingJump);
              }
              active = true;
            }
          }
          const amount = Math.min(
            1,
            Math.max(0, (ball.hitSpeed - SQUASH.min) / (SQUASH.full - SQUASH.min)),
          );
          const peak = Math.min(0.6, SQUASH.peak * amount * intensity);
          // Never softens a squash still on its way out, and only flattens: no stretch to start.
          if (peak > item.squash) {
            item.squash = peak;
            item.squashRate = 0;
            item.squashNx = ball.hitNx;
            item.squashNy = ball.hitNy;
          }
          // A hit also sets the edge rippling, harder the harder the hit; the squash setting
          // scales it too.
          if (ballSettings.get().organic) {
            item.rippleRate3 += RIPPLES.three.kick * amount * intensity;
            item.rippleRate4 += RIPPLES.four.kick * amount * intensity;
          }
          ball.hitSpeed = 0;
        }
        // Small steps, so the springs stay stable when frames are slow.
        const steps = Math.ceil(seconds / 0.008);
        const dt = seconds / steps;
        if (item.ripple3 || item.rippleRate3 || item.ripple4 || item.rippleRate4) {
          for (let i = 0; i < steps; i++) {
            item.rippleRate3 +=
              (-RIPPLES.three.stiffness * item.ripple3 - RIPPLES.three.damping * item.rippleRate3) *
              dt;
            item.ripple3 += item.rippleRate3 * dt;
            item.rippleRate4 +=
              (-RIPPLES.four.stiffness * item.ripple4 - RIPPLES.four.damping * item.rippleRate4) *
              dt;
            item.ripple4 += item.rippleRate4 * dt;
          }
          if (
            Math.abs(item.ripple3) + Math.abs(item.ripple4) < 0.002 &&
            Math.abs(item.rippleRate3) + Math.abs(item.rippleRate4) < 0.05
          ) {
            item.ripple3 = item.ripple4 = item.rippleRate3 = item.rippleRate4 = 0;
          } else {
            active = true;
          }
        }
        if (item.squash === 0 && item.squashRate === 0) continue;
        for (let i = 0; i < steps; i++) {
          item.squashRate +=
            (-SQUASH.stiffness * item.squash - SQUASH.damping * item.squashRate) * dt;
          item.squash += item.squashRate * dt;
        }
        if (Math.abs(item.squash) < 0.002 && Math.abs(item.squashRate) < 0.05) {
          item.squash = 0;
          item.squashRate = 0;
        } else {
          active = true;
        }
      }
      return active;
    };

    /** The moving balls in one frame. */
    const inFrame = (where: Frame) =>
      balls
        .filter((item) => item.moving && !item.hop && !item.tween && item.frame === where)
        .map((item) => item.ball);

    /**
     * Moves a ball from the hero frame to the page frame, keeping it where it is on screen:
     * from then on it rests on the panel, or falls the page, and scrolls with the page.
     */
    const toPage = (item: Dropped, pageTop: number) => {
      const { ball } = item;
      ball.y -= pageTop;
      ball.rest = { x: ball.x, y: ball.y, time: 0 };
      // Not below the panel's top yet, so it can still land on it.
      ball.fallen = false;
      ball.asleep = false;
      item.frame = "page";
      layer.appendChild(item.element);
    };

    /**
     * A ball in the hero that the top of the panel reaches joins the page frame, resting on the
     * panel. That covers a ball falling onto it, and one sitting in the letters (in the gap in
     * the H, say) as the panel rises up to it: the panel scoops it up and carries it along on
     * its top edge instead of covering it.
     */
    const landOnPanel = (page: World, pageTop: number) => {
      if (!page.ledge) return;
      const top = page.ledge.top + pageTop;
      for (const item of balls) {
        const { ball } = item;
        if (item.frame !== "hero" || !item.moving) continue;
        if (ball.y + ball.radius < top) continue;
        // Set on top of the panel, so a ball reached from below is lifted onto it, not buried.
        ball.y = Math.min(ball.y, top - ball.radius);
        toPage(item, pageTop);
      }
    };

    /** Whether launching was blocked at the last scroll, to see when it stops being. */
    let launchWasBlocked = false;

    /**
     * Scrolling moves the panel, so balls in the hero may have just been reached by it. And when
     * scrolling back up brings the button back into play, a ball launches at once rather than
     * waiting for the next tick of the timer.
     */
    const scoopOnScroll = () => {
      const current = refresh();
      landOnPanel(current.page, layer.getBoundingClientRect().top);
      const blocked = launchBlocked();
      if (launchWasBlocked && !blocked && launcher && ballPlayback.isPlaying()) {
        launch();
        schedule();
      }
      launchWasBlocked = blocked;
      wake();
    };

    /** A ball let go behind the risen panel falls out of sight for good: take it away. */
    const clearLost = () => {
      for (let i = balls.length - 1; i >= 0; i--) {
        const { ball, frame: where, element } = balls[i];
        if (where === "hero" && ball.y - ball.radius > window.innerHeight + 200) {
          element.remove();
          balls.splice(i, 1);
        }
      }
    };

    const tick = (time: number) => {
      frame = 0;
      // Capped so a stalled or background tab doesn't make the balls jump.
      const elapsed = Math.min(0.05, previousTime ? (time - previousTime) / 1000 : 1 / 60);
      const from = pointerFrom ?? pointer;
      const to = pointer;
      cursorVelocity =
        from && to ? { x: (to.x - from.x) / elapsed, y: (to.y - from.y) / elapsed } : { x: 0, y: 0 };
      pointerFrom = pointer;
      const current = refresh();
      // Where the page is scrolled to: the page frame's origin in the viewport.
      const origin = layer.getBoundingClientRect();
      const pageTop = origin.top;
      const total = Math.min(elapsed, previousTime ? elapsed : MAX_STEP);
      let remaining = total;
      previousTime = time;

      let awake = balls.some((item) => item.moving && !item.ball.asleep);
      // The dots still to fill, for balls passing them to be caught.
      const catching = CONTAINER_FILL === "catch" ? freeTargets() : [];
      while (awake && remaining > 0) {
        const dt = Math.min(MAX_STEP, remaining);
        remaining -= dt;
        // The cursor, partway along its path over this frame.
        if (from && to) {
          const share = 1 - remaining / total;
          const x = from.x + (to.x - from.x) * share;
          const y = from.y + (to.y - from.y) * share;
          if (current.hero.pusher) Object.assign(current.hero.pusher, { x, y });
          if (current.page.pusher) {
            Object.assign(current.page.pusher, { x: x - origin.left, y: y - origin.top });
          }
        }
        // Each frame's balls move in their own world. Balls reaching the panel pass across.
        const heroAwake = stepBalls(inFrame("hero"), current.hero, dt);
        landOnPanel(current.page, pageTop);
        const pageAwake = stepBalls(inFrame("page"), current.page, dt);
        awake = heroAwake || pageAwake;
        if (catching.length) catchBalls(catching, time);
      }
      clearLost();
      startHops(time);
      if (advanceHops(time)) awake = true;
      if (advanceTweens(time)) awake = true;
      if (bigJumpIfSettled()) awake = true;
      // A ball that has just landed is still easing back after the physics has stopped.
      const easing = springs(elapsed);
      balls.forEach(draw);
      if (awake || easing) frame = window.requestAnimationFrame(tick);
    };

    /** Balls added since the last big jump: the next waits until this many more have come. */
    let addedSinceBigJump = 0;

    /**
     * Once enough balls have settled, every ball is thrown up at once to shake the pile loose.
     * The next big jump waits until as many new balls again have come in, so it doesn't repeat
     * each time the same pile comes to rest.
     */
    const bigJumpIfSettled = (): boolean => {
      const { bigJumpAfter, bigJump } = ballSettings.get();
      if (reducedMotion || bigJumpAfter <= 0 || bigJump <= 0 || addedSinceBigJump < bigJumpAfter) {
        return false;
      }
      const settled = balls.filter((item) => item.moving && !item.slot && item.ball.asleep).length;
      if (settled < bigJumpAfter) return false;
      addedSinceBigJump = 0;
      dropping().forEach((ball) => joltBall(ball, BIG_JUMP_LIFT * bigJump));
      return true;
    };

    /** Restarts the loop if any ball has somewhere to go. */
    const wake = () => {
      const scripted = balls.some((item) => item.hop || item.tween);
      if (frame || (!dropping().some((ball) => !ball.asleep) && !scripted)) return;
      previousTime = 0;
      // Where the mouse wandered while nothing moved is no swipe.
      pointerFrom = pointer;
      frame = window.requestAnimationFrame(tick);
    };

    const relayout = () => {
      refresh();
      balls.forEach(draw);
      wake();
    };

    /**
     * Where a ball of this radius appears: at the centre of the origin when that is marked
     * `inside` (the pill's dot), otherwise below the button.
     */
    const spawnPoint = (radius: number) => {
      // In viewport coordinates, which is the hero frame.
      const box = button!.getBoundingClientRect();
      const x = box.left + box.width / 2;
      const inside = button!.getAttribute("data-ball-origin") === "inside";
      const y = inside ? box.top + box.height / 2 : box.bottom + SPAWN_GAP + radius;
      return { x, y };
    };

    /** A mixed ball keeps its own random colour; otherwise it follows the layer's one colour. */
    const colourBall = (element: HTMLElement, mixed: boolean) => {
      if (mixed) {
        const pick = BALL_PALETTE[Math.floor(Math.random() * BALL_PALETTE.length)];
        element.style.setProperty("--ball-colour", pick);
      } else {
        element.style.removeProperty("--ball-colour");
      }
    };

    /** A ball's element, in the given layer, and the record that goes with it. */
    const makeItem = (ball: Ball, radius: number, where: Frame, parent: HTMLElement): Dropped => {
      const element = document.createElement("span");
      element.className = styles.ball;
      element.style.width = element.style.height = `${radius * 2}px`;
      colourBall(element, ballSettings.get().mixed);
      parent.appendChild(element);
      return {
        ball,
        element,
        frame: where,
        moving: false,
        squash: 0,
        squashRate: 0,
        squashNx: 0,
        squashNy: -1,
        hitsSeen: 0,
        landed: false,
        ripple3: 0,
        ripple4: 0,
        rippleRate3: 0,
        rippleRate4: 0,
        blob: false,
        drawn: "",
        outline: null,
        drawnAt: 0,
        slot: null,
        hop: null,
        tween: null,
      };
    };

    /**
     * Fills the container with balls before anything is on screen. They are dropped in, run
     * through the physics out of sight until they have settled into a pile on its floor, and
     * start asleep there.
     */
    const seedContainer = () => {
      const ledge = refresh().page.ledge;
      if (cancelled || !ledge || CONTAINER_BALLS <= 0) return;
      const { sizeMin, sizeMax } = ballSettings.get();
      const low = Math.min(sizeMin, sizeMax);
      const high = Math.max(sizeMin, sizeMax);
      const seeded: Dropped[] = [];
      for (let i = 0; i < CONTAINER_BALLS; i++) {
        const radius = (low + Math.random() * (high - low)) / 2;
        const left = ledge.left + CONTAINER_INSET + radius;
        const right = ledge.right - CONTAINER_INSET - radius;
        const floor = ledge.bottom - CONTAINER_INSET;
        const ball = createBall(
          left + Math.random() * Math.max(0, right - left),
          floor - radius - Math.random() * 160,
          0,
          radius,
        );
        ball.inside = true;
        ball.fallen = true;
        const item = makeItem(ball, radius, "page", layer);
        item.moving = true;
        seeded.push(item);
        balls.push(item);
      }
      const group = seeded.map((item) => item.ball);
      for (let step = 0; step < SEED_SECONDS / MAX_STEP; step++) {
        if (!stepBalls(group, world!.page, MAX_STEP)) break;
      }
      for (const item of seeded) {
        const { ball } = item;
        // Settled, and its bounces on the way down aren't drawn as squashes.
        ball.asleep = true;
        ball.vx = ball.vy = 0;
        ball.rest = { x: ball.x, y: ball.y, time: 0 };
        ball.hitSpeed = 0;
        item.hitsSeen = ball.hits;
        item.landed = true;
      }
      balls.forEach(draw);
    };

    /**
     * Puts a new ball at the origin, or `offset` px to the side of it (and `offsetY` px below), or
     * at `at` (in the hero
     * frame); it hangs there until it is set moving. `side` sends it that way (-1 left, 1 right);
     * otherwise either, at random. `speed`, a multiple of the drift setting, fixes how fast;
     * otherwise it is random.
     */
    const addBall = ({
      offset = 0,
      offsetY = 0,
      side,
      speed,
      at,
    }: {
      offset?: number;
      offsetY?: number;
      side?: -1 | 1;
      speed?: number;
      at?: { x: number; y: number };
    } = {}):
      | Dropped
      | null => {
      if (cancelled || !button) return null;
      const current = refresh();
      const { sizeMin, sizeMax, drift } = ballSettings.get();
      const low = Math.min(sizeMin, sizeMax);
      const size = low + Math.random() * (Math.max(sizeMin, sizeMax) - low);
      const radius = Math.min(size / 2, current.hero.width / 2);
      const direction = side ?? (Math.random() < 0.5 ? -1 : 1);
      const slowest = drift * DRIFT_MIN_SHARE;
      const spawn = at ?? spawnPoint(radius);
      const ball = createBall(
        spawn.x + offset,
        spawn.y + offsetY,
        direction * (speed !== undefined ? drift * speed : slowest + Math.random() * (drift - slowest)),
        radius,
      );
      const item = makeItem(ball, radius, "hero", heroLayer);
      balls.push(item);
      addedSinceBigJump++;
      trim();
      draw(item);
      return item;
    };

    /** Takes away the oldest balls beyond the most allowed. */
    const trim = () => {
      const most = Math.max(1, ballSettings.get().maxBalls);
      while (balls.length > most) {
        const oldest = balls[0];
        // Anything stacked on it has to fall.
        wakeBall(oldest.ball, dropping());
        balls.shift();
        oldest.element.remove();
      }
      wake();
    };

    const drop = (item: Dropped) => {
      item.moving = true;
      wake();
    };

    /** Whether a ball is still where the next one would appear. */
    const spawnTaken = () => {
      if (!button) return true;
      // The largest a new ball could be, so a smaller one never lands on top of a ball.
      const { sizeMin, sizeMax } = ballSettings.get();
      const radius = Math.max(sizeMin, sizeMax) / 2;
      const { x, y } = spawnPoint(radius);
      return balls.some(
        ({ ball, frame: where }) =>
          where === "hero" && Math.hypot(ball.x - x, ball.y - y) < radius + ball.radius,
      );
    };

    const hero = button?.closest("section");
    // Once the next section has scrolled all the way up over the hero, the balls fixed to it are
    // hidden: near the bottom of the page, where the covering sections end, they would show
    // through under the footer.
    const heroCovered = () => !hero || window.scrollY >= hero.offsetHeight;
    const syncVisibility = () => {
      heroLayer.style.visibility = heroCovered() ? "hidden" : "";
    };
    syncVisibility();
    window.addEventListener("scroll", syncVisibility, { passive: true });
    window.addEventListener("scroll", scoopOnScroll, { passive: true });

    // No launches once the button has scrolled out of view, or the panel has risen too close to
    // it for a ball to fall. The timer keeps running, so they pick up again on the way back,
    // unless the button has paused them.
    const launchBlocked = () => {
      const ledge = refresh().page.ledge;
      if (!button) return false;
      if (button.getBoundingClientRect().bottom < 0) return true;
      if (!ledge) return false;
      const { y } = spawnPoint(Math.max(ballSettings.get().sizeMax, 24) / 2);
      return ledge.top + layer.getBoundingClientRect().top < y + LAUNCH_ROOM;
    };

    const launch = () => {
      // Also skipped while hidden or blocked, so balls don't heap up on one spot and burst apart.
      if (launchBlocked() || document.hidden || spawnTaken()) return;
      const item = addBall();
      if (item) later(() => drop(item), DROP_DELAY_MS);
    };

    /**
     * The first launch: `firstBurst` balls at once, in a row centred under the button, each
     * drifting away from the middle, the outer ones fastest, so they fan out. They are a little
     * out of line, each up to `BURST_DROP_RANGE` px lower, and set off one after another.
     */
    const launchBurst = () => {
      const { firstBurst, sizeMin, sizeMax } = ballSettings.get();
      const count = Math.max(1, Math.round(firstBurst));
      if (count === 1) return launch();
      if (launchBlocked() || document.hidden) return;
      const spacing = Math.max(sizeMin, sizeMax) + BURST_GAP;
      const middle = (count - 1) / 2;
      // Each ball sets off a little after the one before, in a random order across the row.
      const order = Array.from({ length: count }, (_, i) => i).sort(() => Math.random() - 0.5);
      order.forEach((i, k) => {
        const offset = (i - middle) * spacing;
        const out = Math.abs(i - middle) / middle;
        const speed = BURST_DRIFT_INNER + out * (BURST_DRIFT_OUTER - BURST_DRIFT_INNER);
        const offsetY = Math.random() * BURST_DROP_RANGE;
        const delay = k === 0 ? 0 : k * BURST_STAGGER_MS + Math.random() * BURST_STAGGER_MS * 0.5;
        later(() => {
          if (cancelled) return;
          const item = addBall({
            offset,
            offsetY,
            side: offset === 0 ? undefined : offset < 0 ? -1 : 1,
            speed,
          });
          if (item) later(() => drop(item), DROP_DELAY_MS);
        }, delay);
      });
    };

    const schedule = () => {
      window.clearInterval(launcher);
      launcher = window.setInterval(launch, ballSettings.get().interval * 1000);
    };

    /** Starts launching: the first time (page load) with a burst, after that one ball. */
    let launchedBefore = false;
    const start = () => {
      if (launchedBefore) launch();
      else launchBurst();
      launchedBefore = true;
      schedule();
    };

    ballPlayback.set(!reducedMotion);
    let unsubscribe = () => {};

    // Settings changing mid-flight: colour reaches every ball, a new interval restarts the clock
    // (without an extra launch), a lower limit removes the oldest balls. Size and drift apply to
    // the balls launched after. Jelliness wakes the balls that are stuck.
    let applied = ballSettings.get();
    const applySettings = () => {
      const next = ballSettings.get();
      layer.style.setProperty("--ball-colour", next.colour);
      heroLayer.style.setProperty("--ball-colour", next.colour);
      if (next.organic !== applied.organic) balls.forEach(draw);
      if (next.mixed !== applied.mixed) balls.forEach((item) => colourBall(item.element, next.mixed));
      if (next.maxBalls < applied.maxBalls) trim();
      if (
        next.magnet !== applied.magnet ||
        next.magnetReach !== applied.magnetReach ||
        next.cursorPush !== applied.cursorPush ||
        next.cursorSize !== applied.cursorSize
      ) {
        // Next tick's world has the new cursor; wake what it now reaches.
        window.requestAnimationFrame(() => wakeNearCursor());
      }
      // Sleeping balls are woken to try the new softness: a stuck one may now squeeze through.
      if (next.jelly !== applied.jelly || next.jellySpeed !== applied.jellySpeed) {
        balls.forEach(({ ball }) => wakeBall(ball, []));
      }
      if (next.interval !== applied.interval && ballPlayback.isPlaying() && launcher) schedule();
      applied = next;
      relayout();
    };
    layer.style.setProperty("--ball-colour", applied.colour);
    heroLayer.style.setProperty("--ball-colour", applied.colour);
    const unsubscribeSettings = ballSettings.subscribe(applySettings);
    const unsubscribeClear = ballSettings.onClear(() => {
      balls.splice(0).forEach((item) => item.element.remove());
    });

    /**
     * How long to wait before the first ball appears. It does not wait for the wipe to finish:
     * it is let go early enough that, falling from under the button, it reaches the letters just
     * as the wipe completes. The fall is worked out from gravity and the height of the letter
     * below the button.
     */
    const firstBallDelay = () => {
      if (reducedMotion) return 0;
      const { gravity, sizeMin, sizeMax } = ballSettings.get();
      const radius = (sizeMin + sizeMax) / 4;
      const spawn = spawnPoint(radius);
      const letters = Array.from(root.querySelectorAll("[data-ball-letter]")).map((node) => {
        const box = node.getBoundingClientRect();
        return { left: box.left, right: box.right, top: box.top };
      });
      // The letter under the ball, else the nearest the right height.
      const below = letters.filter((letter) => spawn.x >= letter.left && spawn.x <= letter.right);
      const top = Math.min(...(below.length ? below : letters).map((letter) => letter.top));
      const fall = Math.sqrt((2 * Math.max(0, top - spawn.y - radius)) / gravity) * 1000;
      const paint = performance.getEntriesByName("first-contentful-paint")[0];
      const elapsed = performance.now() - (paint?.startTime ?? 0);
      return Math.max(0, WIPE_END_MS - fall - DROP_DELAY_MS - elapsed);
    };

    // Wait for fonts, so the button is where it will stay.
    document.fonts.ready.then(() => {
      if (cancelled) return;
      seedContainer();
      later(() => {
        unsubscribe = ballPlayback.subscribe(() => {
          if (!ballPlayback.isPlaying()) {
            window.clearInterval(launcher);
            return;
          }
          // A ball still waiting under the button (reduced motion) goes first.
          balls.filter((item) => !item.moving).forEach(drop);
          start();
        });
        if (ballPlayback.isPlaying()) start();
        // With reduced motion, show one ball sitting still until play is pressed. It stands in
        // for the first launch, so no burst lands on top of it.
        else if (reducedMotion) {
          addBall();
          launchedBefore = true;
        }
      }, firstBallDelay());
    });

    // Recent scroll positions, and how much of this gesture's speed the balls have been given.
    let samples = [{ time: 0, y: window.scrollY }];
    let given = 0;
    const onScroll = () => {
      const time = performance.now();
      const y = window.scrollY;
      const last = samples[samples.length - 1];
      if (time - last.time > GESTURE_GAP_MS) {
        samples = [{ time: time - 16, y: last.y }];
        given = 0;
      }
      samples.push({ time, y });
      while (samples.length > 2 && time - samples[0].time > SPEED_WINDOW_MS) samples.shift();

      // Positive while scrolling up.
      const from = samples[0];
      const speed = Math.min(
        SCROLL_JOLT.max,
        ((from.y - y) * 1000) / Math.max(SPEED_WINDOW_MS / 2, time - from.time),
      );
      if (speed <= 0) {
        given = 0;
        return;
      }
      // Only a gain in speed pushes the balls, so a steady scroll doesn't keep throwing them.
      if (reducedMotion || !ballSettings.get().scrollJolt || speed < SCROLL_JOLT.min || speed - given < SCROLL_JOLT.step) return;
      const lift = (speed - given) * SCROLL_JOLT.share * ballSettings.get().scrollJolt;
      given = speed;
      dropping().forEach((ball) => joltBall(ball, lift));
      wake();
    };
    window.addEventListener("scroll", onScroll, { passive: true });

    // A click anywhere in the hero throws the balls near it, like a quick scroll up, then drops a new
    // ball where it was clicked (not inside a letter, where it would be stuck). Buttons and links
    // keep their own job, so the play/pause button doesn't also jolt.
    const onHeroClick = (event: MouseEvent) => {
      if (reducedMotion) return;
      if (event.target instanceof Element && event.target.closest("a, button")) return;
      const { clickJolt } = ballSettings.get();
      const at = { x: event.clientX, y: event.clientY };
      if (clickJolt) {
        // Page balls are in the page layer's coordinates, so the click is moved into them.
        const origin = layer.getBoundingClientRect();
        for (const { ball, frame: where, moving, hop, tween } of balls) {
          if (!moving || hop || tween) continue;
          const x = where === "page" ? at.x - origin.left : at.x;
          const y = where === "page" ? at.y - origin.top : at.y;
          if (Math.hypot(ball.x - x, ball.y - y) <= CLICK_JOLT_RADIUS) joltBall(ball, CLICK_LIFT * clickJolt);
        }
      }
      if (!isInLetters(at.x, at.y, refresh().hero.letters)) {
        const item = addBall({ at });
        if (item) {
          item.ball.passCursor = true;
          // No sweep up to the click this frame: from behind, it would clear the new ball and
          // then run into it.
          pointerFrom = pointer;
          drop(item);
          hero?.dispatchEvent(new Event(HERO_BALL_CLICK_EVENT));
        }
      }
      wake();
    };
    hero?.addEventListener("click", onHeroClick);

    // The cursor draws balls in and pushes them aside. Balls at rest in its field, or in its way
    // since it last moved, are woken, as it moves or the page scrolls under it; ones it can't
    // shift settle again.
    const wakeNearCursor = (passed: { x: number; y: number } | null = null) => {
      const current = refresh();
      const origin = layer.getBoundingClientRect();
      for (const { ball, frame: where } of balls) {
        if (!ball.asleep) continue;
        const { magnet, pusher } = current[where];
        if (magnet && magnetField(ball, magnet) > 0) {
          wakeBall(ball, dropping());
          continue;
        }
        if (!pusher) continue;
        // The nearest point to the ball on the cursor's path, in this frame's coordinates.
        const shift = where === "page" ? { x: origin.left, y: origin.top } : { x: 0, y: 0 };
        const start = passed ? { x: passed.x - shift.x, y: passed.y - shift.y } : pusher;
        const dx = pusher.x - start.x;
        const dy = pusher.y - start.y;
        const length = dx * dx + dy * dy;
        const t = length
          ? Math.max(0, Math.min(1, ((ball.x - start.x) * dx + (ball.y - start.y) * dy) / length))
          : 0;
        const near = { ...pusher, x: start.x + dx * t, y: start.y + dy * t };
        if (touchesPusher(ball, near, 1)) wakeBall(ball, dropping());
      }
      wake();
    };
    const wakeAtCursor = () => wakeNearCursor();
    const onPointerMove = (event: PointerEvent) => {
      if (event.pointerType === "touch") {
        pointer = null;
        return;
      }
      const passed = pointer;
      pointer = { x: event.clientX, y: event.clientY };
      wakeNearCursor(passed);
    };
    const onPointerLeave = () => {
      pointer = null;
      refresh();
    };
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    document.documentElement.addEventListener("pointerleave", onPointerLeave);
    window.addEventListener("scroll", wakeAtCursor, { passive: true });

    // The body too: the page bottom moves as images and sections below load.
    const resizeObserver = new ResizeObserver(relayout);
    resizeObserver.observe(root);
    resizeObserver.observe(document.body);
    window.addEventListener("resize", relayout);

    return () => {
      cancelled = true;
      window.cancelAnimationFrame(frame);
      window.clearInterval(launcher);
      timers.forEach((timer) => window.clearTimeout(timer));
      unsubscribe();
      unsubscribeSettings();
      unsubscribeClear();
      resizeObserver.disconnect();
      window.removeEventListener("resize", relayout);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("scroll", syncVisibility);
      window.removeEventListener("scroll", scoopOnScroll);
      window.removeEventListener("scroll", wakeAtCursor);
      window.removeEventListener("pointermove", onPointerMove);
      document.documentElement.removeEventListener("pointerleave", onPointerLeave);
      hero?.removeEventListener("click", onHeroClick);
      balls.forEach((item) => item.element.remove());
    };
  }, []);

  return (
    <>
      <div ref={layerRef} className={styles.layer} aria-hidden="true" />
      <div ref={heroLayerRef} className={styles.heroLayer} aria-hidden="true" />
    </>
  );
}
