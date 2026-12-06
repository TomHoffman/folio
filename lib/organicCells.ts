/**
 * Geometry for organic, morphing cells.
 *
 * Cells are a "power diagram": a Voronoi diagram where each site also has a weight, so a cell
 * can be made bigger or smaller while its neighbours reshape to keep the box filled.
 * All cells are convex, which keeps clipping and insetting simple.
 */

export type Point = { x: number; y: number };
export type Polygon = Point[];

export type CellSite = Point & { weight: number };

/** Keep the part of a convex polygon where `a*x + b*y <= c` (Sutherland–Hodgman). */
export function clipHalfPlane(polygon: Polygon, a: number, b: number, c: number): Polygon {
  const out: Polygon = [];
  for (let i = 0; i < polygon.length; i += 1) {
    const p = polygon[i];
    const q = polygon[(i + 1) % polygon.length];
    const dp = a * p.x + b * p.y - c;
    const dq = a * q.x + b * q.y - c;
    if (dp <= 0) out.push(p);
    if ((dp < 0 && dq > 0) || (dp > 0 && dq < 0)) {
      const t = dp / (dp - dq);
      out.push({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t });
    }
  }
  return out;
}

export function rectPolygon(x0: number, y0: number, x1: number, y1: number): Polygon {
  return [
    { x: x0, y: y0 },
    { x: x1, y: y0 },
    { x: x1, y: y1 },
    { x: x0, y: y1 },
  ];
}

export function powerCells(sites: readonly CellSite[], bounds: Polygon): Polygon[] {
  return sites.map((site, i) => {
    let cell = bounds;
    for (let j = 0; j < sites.length && cell.length > 0; j += 1) {
      if (j === i) continue;
      const other = sites[j];
      cell = clipHalfPlane(
        cell,
        2 * (other.x - site.x),
        2 * (other.y - site.y),
        other.x ** 2 + other.y ** 2 - site.x ** 2 - site.y ** 2 + site.weight - other.weight,
      );
    }
    return cell;
  });
}

function signedArea(polygon: Polygon): number {
  let sum = 0;
  for (let i = 0; i < polygon.length; i += 1) {
    const p = polygon[i];
    const q = polygon[(i + 1) % polygon.length];
    sum += p.x * q.y - q.x * p.y;
  }
  return sum / 2;
}

export function polygonArea(polygon: Polygon): number {
  return Math.abs(signedArea(polygon));
}

export function polygonCentroid(polygon: Polygon): Point | null {
  const area = signedArea(polygon);
  if (Math.abs(area) < 1e-6) return null;
  let x = 0;
  let y = 0;
  for (let i = 0; i < polygon.length; i += 1) {
    const p = polygon[i];
    const q = polygon[(i + 1) % polygon.length];
    const cross = p.x * q.y - q.x * p.y;
    x += (p.x + q.x) * cross;
    y += (p.y + q.y) * cross;
  }
  return { x: x / (6 * area), y: y / (6 * area) };
}

export function polygonBounds(polygon: Polygon) {
  const xs = polygon.map((p) => p.x);
  const ys = polygon.map((p) => p.y);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
}

/** Shrink a convex polygon by `distance` on every side. */
export function insetPolygon(polygon: Polygon, distance: number): Polygon {
  const orientation = Math.sign(signedArea(polygon)) || 1;
  let out = polygon;
  for (let i = 0; i < polygon.length && out.length > 0; i += 1) {
    const p = polygon[i];
    const q = polygon[(i + 1) % polygon.length];
    const length = Math.hypot(q.x - p.x, q.y - p.y);
    if (length < 1e-6) continue;
    // Outward unit normal of edge p→q.
    const nx = (orientation * (q.y - p.y)) / length;
    const ny = (-orientation * (q.x - p.x)) / length;
    out = clipHalfPlane(out, nx, ny, nx * p.x + ny * p.y - distance);
  }
  return out;
}

/** Points per outline. Every outline has the same number, so any two can be blended. */
const OUTLINE_POINTS = 120;

/** The largest corner radius that still fits inside the polygon, up to `radius`. */
function fittingRadius(polygon: Polygon, radius: number): number {
  if (insetPolygon(polygon, radius / 0.9).length > 2) return radius;
  let low = 0;
  let high = radius / 0.9;
  for (let i = 0; i < 8; i += 1) {
    const middle = (low + high) / 2;
    if (insetPolygon(polygon, middle).length > 2) low = middle;
    else high = middle;
  }
  return low * 0.9;
}

/**
 * Outline of a convex polygon with circular corners, as points ordered by the direction they face.
 * Point `k` of one outline corresponds to point `k` of any other, which makes morphing smooth.
 */
export function roundedOutline(polygon: Polygon, radius: number): Polygon {
  if (polygon.length < 3) return [];
  const r = fittingRadius(polygon, radius);
  // Shrink by the radius, then push every point back out by the same amount.
  const core = insetPolygon(polygon, r);
  if (core.length < 3) return [];

  return Array.from({ length: OUTLINE_POINTS }, (_, k) => {
    const angle = (k / OUTLINE_POINTS) * Math.PI * 2;
    const x = Math.cos(angle);
    const y = Math.sin(angle);
    let best = core[0];
    for (const point of core) {
      if (point.x * x + point.y * y > best.x * x + best.y * y) best = point;
    }
    return { x: best.x + r * x, y: best.y + r * y };
  });
}

/** Blend two outlines; `t` runs from 0 (`from`) to 1 (`to`). */
export function blendOutlines(from: Polygon, to: Polygon, t: number): Polygon {
  if (from.length !== to.length) return to;
  return to.map((point, i) => ({
    x: from[i].x + (point.x - from[i].x) * t,
    y: from[i].y + (point.y - from[i].y) * t,
  }));
}

export function outlinePath(outline: Polygon): string {
  if (outline.length < 3) return "";
  return `M${outline.map((p) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join("L")}Z`;
}

/** Points per outline once spaced evenly, which cells need before they can be dented. */
const EVEN_POINTS = 160;

/** The same shape with its points spaced evenly around the edge. */
export function evenOutline(outline: Polygon): Polygon {
  if (outline.length < 3) return [];
  const lengths = outline.map((p, i) => {
    const q = outline[(i + 1) % outline.length];
    return Math.hypot(q.x - p.x, q.y - p.y);
  });
  const step = lengths.reduce((sum, length) => sum + length, 0) / EVEN_POINTS;

  let edge = 0;
  let travelled = 0;
  return Array.from({ length: EVEN_POINTS }, (_, k) => {
    while (edge < outline.length - 1 && travelled + lengths[edge] < k * step) {
      travelled += lengths[edge];
      edge += 1;
    }
    const p = outline[edge];
    const q = outline[(edge + 1) % outline.length];
    const t = lengths[edge] > 0 ? Math.min(1, (k * step - travelled) / lengths[edge]) : 0;
    return { x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t };
  });
}

/** The smallest convex polygon around a set of points. */
export function convexHull(points: Polygon): Polygon {
  const sorted = [...points].sort((a, b) => a.x - b.x || a.y - b.y);
  const turn = (o: Point, a: Point, b: Point) =>
    (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const chain = (ordered: Polygon) => {
    const out: Polygon = [];
    for (const p of ordered) {
      while (out.length > 1 && turn(out[out.length - 2], out[out.length - 1], p) <= 0) out.pop();
      out.push(p);
    }
    return out.slice(0, -1);
  };
  return [...chain(sorted), ...chain([...sorted].reverse())];
}

/** A side of an obstacle: points with `x*px + y*py < reach` are on the inner side. */
type Side = { x: number; y: number; reach: number };

/** A convex area to keep clear: its edge, and the same shape as sides. */
export type Obstacle = { edge: Polygon; sides: Side[] };

/** The area to keep clear around a rounded outline (from `roundedOutline`). */
export function obstacleAround(outline: Polygon, margin: number): Obstacle | null {
  if (outline.length !== OUTLINE_POINTS) return null;
  const edge: Polygon = [];
  const sides = outline.map((point, k) => {
    const angle = (k / OUTLINE_POINTS) * Math.PI * 2;
    const x = Math.cos(angle);
    const y = Math.sin(angle);
    edge.push({ x: point.x + x * margin, y: point.y + y * margin });
    return { x, y, reach: point.x * x + point.y * y + margin };
  });
  return { edge, sides };
}

/**
 * Move a point that is inside the obstacle straight out, away from its middle, so that it
 * leaves on the side where it already was.
 */
export function pushOut(point: Point, obstacle: Obstacle, clearance: number): Point {
  if (!isInside(point, obstacle)) return point;
  const centre = polygonCentroid(obstacle.edge);
  if (!centre) return point;
  const length = Math.hypot(point.x - centre.x, point.y - centre.y);
  const x = length > 0.5 ? (point.x - centre.x) / length : 0;
  const y = length > 0.5 ? (point.y - centre.y) / length : -1;
  let exit = Infinity;
  for (const side of obstacle.sides) {
    const along = side.x * x + side.y * y;
    if (along > 1e-9) {
      exit = Math.min(exit, (side.reach - side.x * centre.x - side.y * centre.y) / along);
    }
  }
  if (!Number.isFinite(exit)) return point;
  return { x: centre.x + x * (exit + clearance), y: centre.y + y * (exit + clearance) };
}

function isInside(point: Point, obstacle: Obstacle): boolean {
  return obstacle.sides.every((s) => s.x * point.x + s.y * point.y < s.reach);
}

/** Where the line from an outside point to an inside one meets the obstacle. */
function meetingPoint(outside: Point, inside: Point, obstacle: Obstacle): Point {
  let t = 0;
  for (const side of obstacle.sides) {
    const start = side.x * outside.x + side.y * outside.y - side.reach;
    const change = side.x * (inside.x - outside.x) + side.y * (inside.y - outside.y);
    if (start > 0 && change < 0) t = Math.max(t, -start / change);
  }
  return { x: outside.x + (inside.x - outside.x) * t, y: outside.y + (inside.y - outside.y) * t };
}

type Crossing = {
  point: Point;
  /** True where the outline goes into the obstacle. */
  entering: boolean;
  /** Index of the outline point just before the crossing. */
  after: number;
  /** Position around the obstacle. */
  angle: number;
};

/**
 * The parts of a convex outline outside a convex obstacle, as closed loops. Each loop follows
 * the outline, then runs back along the obstacle's edge to where the outline comes out again.
 */
function cutAway(outline: Polygon, obstacle: Obstacle): Polygon[] {
  const inside = outline.map((p) => isInside(p, obstacle));
  const centre = polygonCentroid(obstacle.edge);
  if (!centre) return [outline];
  const angleOf = (p: Point) => Math.atan2(p.y - centre.y, p.x - centre.x);
  /** Angle travelled going backwards around the obstacle from `a` to `b`. */
  const backwards = (a: number, b: number) => (a - b + Math.PI * 4) % (Math.PI * 2);

  const crossings: Crossing[] = [];
  outline.forEach((p, i) => {
    const j = (i + 1) % outline.length;
    if (inside[i] === inside[j]) return;
    const point = inside[i]
      ? meetingPoint(outline[j], p, obstacle)
      : meetingPoint(p, outline[j], obstacle);
    crossings.push({ point, entering: inside[j], after: i, angle: angleOf(point) });
  });
  if (crossings.length === 0) return inside[0] ? [] : [outline];

  const edge = obstacle.edge.map((point) => ({ point, angle: angleOf(point) }));
  const used = new Set<Crossing>();
  const loops: Polygon[] = [];

  crossings.forEach((first) => {
    if (first.entering || used.has(first)) return;
    const loop: Polygon = [];
    let exit = first;
    while (!used.has(exit)) {
      used.add(exit);
      loop.push(exit.point);
      // Along the outline to where it next goes in.
      const entry = crossings[(crossings.indexOf(exit) + 1) % crossings.length];
      for (let i = exit.after; i !== entry.after; ) {
        i = (i + 1) % outline.length;
        loop.push(outline[i]);
      }
      loop.push(entry.point);
      // Then backwards along the obstacle to the nearest way out.
      let next = first;
      let travel = Infinity;
      for (const candidate of crossings) {
        const distance = backwards(entry.angle, candidate.angle);
        if (!candidate.entering && distance < travel) {
          travel = distance;
          next = candidate;
        }
      }
      edge
        .map(({ point, angle }) => ({ point, distance: backwards(entry.angle, angle) }))
        .filter(({ distance }) => distance > 0 && distance < travel)
        .sort((a, b) => a.distance - b.distance)
        .forEach(({ point }) => loop.push(point));
      exit = next;
    }
    if (loop.length > 2) loops.push(loop);
  });

  return loops;
}

/** How far around a crease the edge is softened, and the smallest piece worth drawing. */
const CREASE_REACH = 18;
const SMALLEST_PIECE = 600;

/**
 * Press a soft cell against the obstacle: whatever overlaps is cut out, so the edge follows the
 * obstacle's contour and no space is left between them. Cells can bend right round a corner.
 * Returns the remaining parts, largest first; there are two if the obstacle cuts right across.
 */
export function dentOutline(outline: Polygon, obstacle: Obstacle): Polygon[] {
  if (outline.length === 0) return [];

  let loops = cutAway(outline, obstacle);
  const centre = polygonCentroid(obstacle.edge);
  if (loops.length === 1 && loops[0] === outline) {
    // Untouched, unless the obstacle sits wholly inside the cell: then keep the larger side.
    const surrounds =
      centre !== null &&
      outline.every((p, i) => {
        const q = outline[(i + 1) % outline.length];
        return (q.x - p.x) * (centre.y - p.y) - (q.y - p.y) * (centre.x - p.x) >= 0;
      });
    if (!surrounds) return [outline];
    // These cuts overlap each other, so only the largest is kept.
    const cuts = obstacle.sides.map((s) => clipHalfPlane(outline, -s.x, -s.y, -s.reach));
    loops = [cuts.reduce((best, cut) => (areaOf(cut) > areaOf(best) ? cut : best))];
  }

  return loops
    .filter((loop) => areaOf(loop) > SMALLEST_PIECE)
    .sort((a, b) => areaOf(b) - areaOf(a))
    .map((loop) => finishPiece(loop, obstacle));
}

const areaOf = (polygon: Polygon) => (polygon.length > 2 ? polygonArea(polygon) : 0);

/** Even out a cut piece and soften the creases where it meets the obstacle's edge. */
function finishPiece(piece: Polygon, obstacle: Obstacle): Polygon {
  let points = evenOutline(piece);

  // Soften the creases where the cell meets the obstacle's edge.
  const creases = points.map((p) =>
    obstacle.sides.every((s) => s.x * p.x + s.y * p.y - s.reach < CREASE_REACH),
  );
  for (let pass = 0; pass < 5; pass += 1) {
    const before = points;
    points = before.map((p, i) => {
      if (!creases[i]) return p;
      const a = before[(i + before.length - 1) % before.length];
      const b = before[(i + 1) % before.length];
      const next = { x: (a.x + p.x * 2 + b.x) / 4, y: (a.y + p.y * 2 + b.y) / 4 };
      return isInside(next, obstacle) ? p : next;
    });
  }
  return points;
}
