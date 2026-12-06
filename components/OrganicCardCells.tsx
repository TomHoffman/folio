"use client";

import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import {
  getHomeHeroGridAccentDotColor,
  homeHeroGridCards,
  type HomeHeroGridCard,
} from "@/data/homeHeroGridCards";
import {
  blendOutlines,
  convexHull,
  dentOutline,
  evenOutline,
  insetPolygon,
  obstacleAround,
  outlinePath,
  polygonArea,
  polygonBounds,
  polygonCentroid,
  powerCells,
  pushOut,
  rectPolygon,
  roundedOutline,
  type CellSite,
  type Obstacle,
  type Polygon,
} from "@/lib/organicCells";
import type { CellSettings } from "./cellSettings";
import styles from "./OrganicCardCells.module.css";

/** Below this stage width: fewer cells, tighter corners and a full-width open card. */
const COMPACT_WIDTH = 700;
const CARD_COUNT_COMPACT = 7;
/** Corner roundness on narrow stages, relative to the setting. */
const COMPACT_RADIUS_SCALE = 0.65;
/** Title column beside the image in a wide open card. */
const SIDEBAR_WIDTH = 280;
/** Narrowest open card that puts its title beside the image. */
const WIDE_CARD_MIN = 480;
/** Share of the journey after which the card has visibly taken its shape. */
const SHAPE_ARRIVED = 0.85;

type Cell = CellSite & {
  /** Resting size relative to the others. */
  size: number;
  /** Eased growth factor, so hover states morph rather than jump. */
  growth: number;
  phase: number;
};

type CellElements = {
  outline: SVGPathElement | null;
  clip: SVGPathElement | null;
  frame: SVGRectElement | null;
  image: SVGImageElement | null;
  label: SVGGElement | null;
};

type Rect = { x: number; y: number; width: number; height: number };

/** Small deterministic random generator, so the layout is the same on every load. */
function seededRandom(seed: number) {
  let state = seed;
  return () => {
    state = (state * 16807) % 2147483647;
    return (state - 1) / 2147483646;
  };
}

function createCells(count: number, width: number, height: number): Cell[] {
  const random = seededRandom(11);
  const columns = Math.max(2, Math.round(Math.sqrt((count * width) / height)));
  const rows = Math.ceil(count / columns);
  return Array.from({ length: count }, (_, i) => {
    const row = Math.floor(i / columns);
    const inRow = row === rows - 1 ? count - row * columns : columns;
    return {
      x: ((i % columns) + 0.25 + random() * 0.5) * (width / inRow),
      y: (row + 0.25 + random() * 0.5) * (height / rows),
      weight: 0,
      size: 0.65 + random() * 0.7,
      growth: 1,
      phase: random() * Math.PI * 2,
    };
  });
}

type StepOptions = {
  time: number;
  /** The hovered or focused cell. */
  activeIndex: number;
  /** 1 jumps straight to the target growth; smaller values ease towards it. */
  easing: number;
  moving: boolean;
  settings: CellSettings;
  radius: number;
};

type Layout = {
  /** One outline per cell; empty for the cell that has stepped out. */
  outlines: Polygon[];
  /** Any further parts of a cell the card has cut in two, so that no hole is left. */
  extras: Polygon[][];
  /** The area each cell is showing, used to even them out. */
  areas: number[];
  centres: ({ x: number; y: number } | null)[];
};

/** A card moving to the centre, or the open card there. */
type Lead = { index: number; outline: Polygon };

/** A former open card shrinking back to a cell. `t` runs from 0 (card) to 1 (cell). */
type Settling = { index: number; from: Polygon; t: number };

const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

/**
 * Outlines for the cells as they stand. Cards that are arriving or settling back are solid
 * shapes: the other cells share the whole stage between them and are dented around those, so
 * there are no holes while the shapes change.
 */
function layoutCells(
  cells: Cell[],
  bounds: Polygon,
  options: StepOptions,
  lead: Lead | null,
  settling: Settling[],
): Layout {
  const { settings, radius } = options;
  const members = cells
    .map((_, i) => i)
    .filter((i) => i !== lead?.index && !settling.some((card) => card.index === i));
  const solid = members.map((i) => cells[i]);
  const polygons = powerCells(solid, bounds);
  const layout: Layout = {
    outlines: cells.map(() => []),
    extras: cells.map(() => []),
    areas: cells.map(() => 0),
    centres: [],
  };
  const rounded = (polygon: Polygon) =>
    roundedOutline(insetPolygon(polygon, settings.gap / 2), radius);

  const obstacles: Obstacle[] = [];
  const keepClear = (outline: Polygon) => {
    const obstacle = obstacleAround(outline, settings.gap);
    if (obstacle) obstacles.push(obstacle);
  };
  /** The parts of an outline left once every card so far is cut out of it, largest first. */
  const dent = (outline: Polygon) =>
    obstacles
      .reduce(
        (parts, obstacle) => parts.flatMap((part) => dentOutline(part, obstacle)),
        [outline],
      )
      .sort((a, b) => polygonArea(b) - polygonArea(a));

  if (lead) {
    layout.outlines[lead.index] = lead.outline;
    keepClear(lead.outline);
  }

  settling.forEach(({ index, from, t }) => {
    // The cell it is heading for: the one it would have among the others.
    const cell = powerCells([...solid, cells[index]], bounds)[solid.length];
    const target = rounded(cell);
    const outline = target.length ? blendOutlines(from, target, easeInOut(t)) : from;
    const [main = [], ...rest] = dent(outline);
    layout.outlines[index] = main;
    layout.extras[index] = rest;
    layout.areas[index] = polygonArea(cell);
    layout.centres[index] = polygonCentroid(cell);
    keepClear(outline);
  });

  members.forEach((i, k) => {
    const outline = rounded(polygons[k]);
    if (obstacles.length === 0) {
      layout.outlines[i] = outline;
      layout.areas[i] = polygonArea(polygons[k]);
      layout.centres[i] = polygonCentroid(polygons[k]);
      return;
    }
    const [main = [], ...rest] = dent(evenOutline(outline));
    layout.outlines[i] = main;
    layout.extras[i] = rest;
    layout.areas[i] = [main, ...rest].reduce((sum, part) => sum + polygonArea(part), 0);
    layout.centres[i] = main.length > 2 ? polygonCentroid(main) : null;
  });

  return layout;
}

/** Nudge the cells one tick towards their sizes, with a slow wander. */
function relaxCells(
  cells: Cell[],
  layout: Layout,
  options: StepOptions,
  lead: { index: number; outline: Polygon } | null,
) {
  const { time, activeIndex, easing, moving, settings } = options;
  const members = cells.map((_, i) => i).filter((i) => i !== lead?.index);
  const total = members.reduce((sum, i) => sum + layout.areas[i], 0);
  const obstacle = lead ? obstacleAround(lead.outline, settings.gap) : null;

  const wanted = members.map((i) => {
    const cell = cells[i];
    const target = i === activeIndex ? settings.hoverGrowth : 1;
    cell.growth += (target - cell.growth) * easing;
    const pulse = moving ? 1 + settings.pulse * Math.sin(time * 0.55 + cell.phase * 3) : 1;
    return cell.size * cell.growth * pulse;
  });
  const wantedSum = wanted.reduce((sum, value) => sum + value, 0);

  const spacing = Math.sqrt(total / members.length);
  members.forEach((i, k) => {
    const cell = cells[i];
    // Nudge the weight until the cell reaches its target area.
    cell.weight += ((wanted[k] / wantedSum) * total - layout.areas[i]) * 0.1;

    // Keep each site near the middle of its cell (plus a slow wander) so shapes stay rounded.
    const centre = layout.centres[i];
    if (centre) {
      const wander = moving ? spacing * settings.drift : 0;
      cell.x += (centre.x + Math.cos(time * 0.4 + cell.phase) * wander - cell.x) * 0.08;
      cell.y += (centre.y + Math.sin(time * 0.31 + cell.phase * 2) * wander - cell.y) * 0.08;
    }
    if (obstacle) {
      const clear = pushOut(cell, obstacle, 12);
      cell.x = clear.x;
      cell.y = clear.y;
    }
  });

  const mean = members.reduce((sum, i) => sum + cells[i].weight, 0) / members.length;
  members.forEach((i) => {
    cells[i].weight -= mean;
  });
}

function imageSource(card: HomeHeroGridCard): string | null {
  if (card.media.kind !== "image") return null;
  return Array.isArray(card.media.sources) ? card.media.sources[0] : card.media.sources;
}

function setBox(element: SVGElement | null, box: Rect) {
  if (!element) return;
  element.setAttribute("x", box.x.toFixed(1));
  element.setAttribute("y", box.y.toFixed(1));
  element.setAttribute("width", Math.max(0, box.width).toFixed(1));
  element.setAttribute("height", Math.max(0, box.height).toFixed(1));
}

/**
 * Draw one card in its current outline. The image and title sit as in the earlier hero grid:
 * title beside the image on a wide tile, otherwise below it. They only show on the open card.
 */
function drawCell(outline: Polygon, extras: Polygon[], elements: CellElements, wide: boolean) {
  const path = outlinePath(outline);
  elements.outline?.setAttribute("d", path + extras.map(outlinePath).join(""));
  elements.clip?.setAttribute("d", path);
  if (!path) return;

  const box = polygonBounds(outline);
  const sidebar = wide ? Math.min(SIDEBAR_WIDTH, box.width * 0.42) : 0;
  const frame = {
    x: box.x + 8,
    y: box.y + 8,
    width: box.width - 16 - (wide ? sidebar : 0),
    height: box.height - 16 - (wide ? 0 : 46),
  };
  setBox(elements.frame, frame);
  setBox(elements.image, frame);

  const labelX = wide ? frame.x + frame.width + 14 : box.x + 16;
  const labelY = box.y + box.height - 28;
  elements.label?.setAttribute("transform", `translate(${labelX.toFixed(1)} ${labelY.toFixed(1)})`);
}

type Lifted = {
  index: number;
  /** Seconds into the journey to the centre. */
  time: number;
  /** The cell's outline where it was clicked. */
  start: Polygon;
};

type Motion = {
  lifted: Lifted | null;
  /** Outlines on screen now. */
  shown: Polygon[];
  settling: Settling[];
};

/**
 * Experiment: the home hero cards as organic cells that drift and grow on hover. A clicked cell
 * moves to the centre as it becomes a uniform card, then shows its content, while the others
 * stay soft and are pushed out of its way. A card it replaces melts back among them.
 */
export function OrganicCardCells({ settings }: { settings: CellSettings }) {
  const clipPrefix = useId();
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const compact = size.width < COMPACT_WIDTH;
  const count = compact ? Math.min(settings.cards, CARD_COUNT_COMPACT) : settings.cards;
  const cards = homeHeroGridCards.slice(0, count);

  const [openChoice, setOpenChoice] = useState<number | null>(null);
  const openIndex = openChoice !== null && openChoice < count ? openChoice : null;
  const [readyIndex, setReadyIndex] = useState<number | null>(null);
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  const cellsRef = useRef<Cell[]>([]);
  const elementsRef = useRef<CellElements[]>([]);
  const stateRef = useRef({ openIndex, activeIndex });
  const settingsRef = useRef(settings);
  const motionRef = useRef<Motion>({ lifted: null, shown: [], settling: [] });
  /** Redraws without animation; used when motion is reduced. */
  const redrawRef = useRef<() => void>(() => {});

  useLayoutEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const measure = () => {
      const width = stage.clientWidth;
      const height = stage.clientHeight;
      setSize((previous) =>
        previous.width === width && previous.height === height ? previous : { width, height },
      );
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(stage);
    return () => observer.disconnect();
  }, []);

  useLayoutEffect(() => {
    stateRef.current.activeIndex = activeIndex;
    settingsRef.current = settings;
  }, [activeIndex, settings]);

  const changeOpen = useCallback((next: number | null) => {
    stateRef.current.openIndex = next;
    setOpenChoice(next);
  }, []);

  useLayoutEffect(() => {
    const { width, height } = size;
    const stage = stageRef.current;
    if (!stage || width === 0 || height === 0) return;

    const narrow = width < COMPACT_WIDTH;
    const cells = createCells(count, width, height);
    cellsRef.current = cells;
    const motion = motionRef.current;
    motion.lifted = null;
    motion.settling = [];
    motion.shown = [];
    if (stateRef.current.openIndex !== null && stateRef.current.openIndex >= count) {
      stateRef.current.openIndex = null;
      setOpenChoice(null);
    }

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let clock = 0;
    let ready: number | null = null;

    const bounds = () => {
      const half = settingsRef.current.gap / 2;
      return rectPolygon(half, half, width - half, height - half);
    };
    const stepOptions = (easing: number): StepOptions => ({
      time: clock,
      activeIndex: reducedMotion ? -1 : (stateRef.current.activeIndex ?? -1),
      easing,
      moving: !reducedMotion,
      settings: settingsRef.current,
      radius: settingsRef.current.cellRadius * (narrow ? COMPACT_RADIUS_SCALE : 1),
    });

    const cardRect = (): Rect => {
      const { gap, openWidth, openHeight } = settingsRef.current;
      const cardWidth = narrow ? width - gap * 2 : width * openWidth;
      const cardHeight = height * openHeight;
      return {
        x: (width - cardWidth) / 2,
        y: (height - cardHeight) / 2,
        width: cardWidth,
        height: cardHeight,
      };
    };

    /** Outline of the lifted card at its point in the journey: moving and reshaping at once. */
    const liftedOutline = ({ start, time }: Lifted): Polygon => {
      const { morphSeconds, openRadius } = settingsRef.current;
      const card = cardRect();
      const shape = roundedOutline(
        rectPolygon(card.x, card.y, card.x + card.width, card.y + card.height),
        openRadius,
      );
      return blendOutlines(start, shape, easeInOut(Math.min(1, time / morphSeconds)));
    };

    /**
     * Move the lifted card along. When the choice changes, the new card sets off at once while
     * the one it replaces shrinks back among the others, which are pushed out of the way.
     */
    const advanceCard = (elapsed: number) => {
      const wanted = stateRef.current.openIndex;
      const leaving = motion.lifted?.index ?? null;
      const { morphSeconds } = settingsRef.current;

      motion.settling.forEach((card) => {
        card.t = Math.min(1, card.t + elapsed / morphSeconds);
      });
      motion.settling = motion.settling.filter((card) => card.t < 1);

      if (wanted !== leaving) {
        let lifted: Lifted | null = null;
        if (wanted !== null) {
          const shown = motion.shown[wanted];
          const { x, y } = cells[wanted];
          // A cell can be wrapped around another card, so take the convex shape of it.
          const start = shown?.length
            ? convexHull(shown)
            : rectPolygon(x - 20, y - 20, x + 20, y + 20);
          lifted = { index: wanted, time: 0, start: roundedOutline(start, 0) };
          motion.settling = motion.settling.filter((card) => card.index !== wanted);
        }
        const outline = motion.shown[leaving ?? -1];
        if (leaving !== null && leaving < count && outline?.length) {
          // It rejoins as an ordinary cell where it is, and is pushed aside from there.
          const centre = polygonCentroid(outline);
          if (centre) Object.assign(cells[leaving], centre, { weight: 0, growth: 1 });
          motion.settling.push({
            index: leaving,
            from: roundedOutline(convexHull(outline), 0),
            t: 0,
          });
        }
        motion.lifted = lifted;
      }

      if (motion.lifted) {
        motion.lifted.time = Math.min(morphSeconds, motion.lifted.time + elapsed);
      }
    };

    const draw = (easing: number) => {
      const options = stepOptions(easing);
      const lead = motion.lifted
        ? { index: motion.lifted.index, outline: liftedOutline(motion.lifted) }
        : null;

      const layout = layoutCells(cells, bounds(), options, lead, motion.settling);
      relaxCells(cells, layout, options, lead);
      const { outlines, extras } = layout;

      motion.shown = outlines;
      const card = cardRect();
      const wide = card.width >= WIDE_CARD_MIN && card.width > card.height * 1.15;
      outlines.forEach((outline, i) => {
        const elements = elementsRef.current[i];
        if (elements) drawCell(outline, extras[i] ?? [], elements, wide);
      });

      // Content only appears once the card has its shape; the easing's tail is imperceptible.
      const arrived =
        motion.lifted &&
        motion.lifted.index === stateRef.current.openIndex &&
        motion.lifted.time >= settingsRef.current.morphSeconds * SHAPE_ARRIVED
          ? motion.lifted.index
          : null;
      if (arrived !== ready) {
        ready = arrived;
        setReadyIndex(arrived);
      }
    };

    /** Show the end state straight away. */
    const jump = () => {
      motion.settling = [];
      motion.lifted = null;
      for (let i = 0; i < 160; i += 1) {
        const options = stepOptions(1);
        relaxCells(cells, layoutCells(cells, bounds(), options, null, []), options, null);
      }
      draw(1);
      if (stateRef.current.openIndex === null) return;
      advanceCard(0);
      advanceCard(Number.MAX_SAFE_INTEGER);
      for (let i = 0; i < 80; i += 1) draw(1);
    };

    jump();
    redrawRef.current = reducedMotion ? jump : () => {};
    if (reducedMotion) return;

    let frame = 0;
    let previous: number | null = null;
    const loop = (now: number) => {
      const elapsed = previous === null ? 0 : Math.min(0.05, (now - previous) / 1000);
      previous = now;
      clock += elapsed * settingsRef.current.speed;
      advanceCard(elapsed);
      draw(0.05);
      frame = window.requestAnimationFrame(loop);
    };

    // Only animate while the stage is on screen.
    const visibility = new IntersectionObserver(([entry]) => {
      window.cancelAnimationFrame(frame);
      previous = null;
      if (entry.isIntersecting) frame = window.requestAnimationFrame(loop);
    });
    visibility.observe(stage);

    return () => {
      visibility.disconnect();
      window.cancelAnimationFrame(frame);
    };
  }, [size, count]);

  useEffect(() => {
    redrawRef.current();
  }, [openIndex, activeIndex, settings]);

  const toggle = (index: number) => changeOpen(openIndex === index ? null : index);

  return (
    <div
      ref={stageRef}
      className={styles.stage}
      style={{ "--cells-contrast": `${settings.contrast}%` } as React.CSSProperties}
    >
      {size.width > 0 ? (
        <svg
          className={styles.svg}
          width={size.width}
          height={size.height}
          viewBox={`0 0 ${size.width} ${size.height}`}
          role="group"
          aria-label="Cards"
          onPointerLeave={() => setActiveIndex(null)}
        >
          {cards.map((card, i) => {
            const isOpen = openIndex === i;
            const source = imageSource(card);
            const register = <K extends keyof CellElements>(key: K) => {
              return (element: CellElements[K]) => {
                elementsRef.current[i] ??= {
                  outline: null,
                  clip: null,
                  frame: null,
                  image: null,
                  label: null,
                };
                elementsRef.current[i][key] = element;
              };
            };
            return (
              <g
                key={card.id}
                className={styles.cell}
                data-open={isOpen || undefined}
                data-ready={(isOpen && readyIndex === i) || undefined}
                data-active={activeIndex === i || undefined}
                role="button"
                tabIndex={0}
                aria-pressed={isOpen}
                aria-label={card.label}
                onPointerEnter={(event) => {
                  if (event.pointerType === "mouse") setActiveIndex(i);
                }}
                onFocus={(event) => {
                  if (event.currentTarget.matches(":focus-visible")) setActiveIndex(i);
                }}
                onBlur={() => setActiveIndex(null)}
                onClick={() => toggle(i)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    toggle(i);
                  } else if (event.key === "Escape") {
                    changeOpen(null);
                  }
                }}
              >
                <path ref={register("outline")} className={styles.shape} />
                {source ? (
                  <>
                    {/* Clipped twice: to the cell as it morphs, and to the rounded image frame. */}
                    <clipPath id={`${clipPrefix}-cell-${i}`}>
                      <path ref={register("clip")} />
                    </clipPath>
                    <clipPath id={`${clipPrefix}-frame-${i}`}>
                      <rect ref={register("frame")} rx={12} />
                    </clipPath>
                    <g className={styles.image} clipPath={`url(#${clipPrefix}-cell-${i})`}>
                      <image
                        ref={register("image")}
                        href={source}
                        preserveAspectRatio="xMidYMid slice"
                        clipPath={`url(#${clipPrefix}-frame-${i})`}
                      />
                    </g>
                  </>
                ) : null}
                <g ref={register("label")} className={styles.label}>
                  <g className={styles.labelContent}>
                    <circle cx={3.5} r={3.5} fill={getHomeHeroGridAccentDotColor(card.accentDot)} />
                    <text x={15} dominantBaseline="central">
                      {card.label}
                    </text>
                  </g>
                </g>
              </g>
            );
          })}
        </svg>
      ) : null}
    </div>
  );
}
