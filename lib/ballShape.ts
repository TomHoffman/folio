/**
 * The outline of a ball that is not a perfect circle: drawn on top of the physics, which keeps
 * every ball round. A hit flattens it into a patch against the surface and sets its edge
 * rippling; a ball pinched in a gap goes flat where it touches, bulges out sideways, sags under
 * its own weight and keeps a slow wobble, so it reads as a soft blob rather than a squashed
 * circle. Positions are in pixels from the ball's centre.
 */

export type BallShapeInput = {
  /** What the ball is, and what it is squeezed to by the physics (`radius`). */
  baseRadius: number;
  radius: number;
  /** How pinched it is, 0 to 1, and along which direction (radians). */
  squeeze: number;
  squeezeAngle: number;
  /** Outward normals (from the surface towards the ball) of what it is touching. */
  contacts: { nx: number; ny: number }[];
  /** Impact flattening and the normal it acts along. */
  squash: number;
  squashNx: number;
  squashNy: number;
  /** The two higher ripples left by an impact (3 and 4 lobes), as a share of the radius. */
  ripple3: number;
  ripple4: number;
  /** Seconds, for the slow wobble. */
  time: number;
  /** Distance from the centre down to the bottom of the page: nothing is drawn past it. */
  floorGap: number;
};

export type BallShape = {
  /** `clip-path` value, relative to the box below. */
  path: string;
  /** The box that holds it, from the ball's centre. */
  left: number;
  top: number;
  width: number;
  height: number;
};

/** Points round the edge: enough to look smooth at the sizes the balls come in. */
const POINTS = 28;
const COSINES = Array.from({ length: POINTS }, (_, k) => Math.cos((k / POINTS) * Math.PI * 2));
const SINES = Array.from({ length: POINTS }, (_, k) => Math.sin((k / POINTS) * Math.PI * 2));

/** How far the flat patch of a hit spreads, as a share of the squash. */
const PATCH = 0.3;
/** How far a pinched ball bulges sideways, how much of the pinch it loses lengthways. */
const BULGE = 0.9;
const PINCH_LENGTH = 0.5;
/** How far the underside of a pinched ball hangs down, as a share of the radius. */
const SAG = 0.35;
/** Strength of the slow wobble of a pinched ball (as a share of the radius), and its speeds. */
const WOBBLE = 0.1;
const WOBBLE_MAX_SQUEEZE = 0.6;

/** Rounds the corners of a closed outline: each point drifts towards its neighbours' middle. */
function smooth(xs: number[], ys: number[], passes: number) {
  const n = xs.length;
  for (let pass = 0; pass < passes; pass++) {
    const x0 = xs.slice();
    const y0 = ys.slice();
    for (let k = 0; k < n; k++) {
      const before = (k + n - 1) % n;
      const after = (k + 1) % n;
      xs[k] = x0[k] * 0.5 + (x0[before] + x0[after]) * 0.25;
      ys[k] = y0[k] * 0.5 + (y0[before] + y0[after]) * 0.25;
    }
  }
}

/** How many times the outline is rounded off after the flats are cut. */
const SMOOTHING = 3;

/** The outline's points, x then y, in pixels from the ball's centre. */
export type BallOutline = { xs: number[]; ys: number[] };

export function ballOutline(input: BallShapeInput): BallOutline {
  const { baseRadius: R, radius, squeeze, contacts, squash, ripple3, ripple4, time, floorGap } =
    input;
  const squashAngle = Math.atan2(input.squashNy, input.squashNx);
  const pinched = Math.min(1, squeeze / WOBBLE_MAX_SQUEEZE);
  const axisX = Math.cos(input.squeezeAngle);
  const axisY = Math.sin(input.squeezeAngle);
  const sideScale = 1 + squeeze * BULGE;
  const lengthScale = 1 - squeeze * PINCH_LENGTH;

  const xs: number[] = [];
  const ys: number[] = [];
  for (let k = 0; k < POINTS; k++) {
    const cos = COSINES[k];
    const sin = SINES[k];
    const theta = (k / POINTS) * Math.PI * 2;

    // The edge ripples after a hit, and wanders slowly while pinched.
    let rho = R;
    if (ripple3 || ripple4) {
      rho *=
        1 +
        ripple3 * Math.cos(3 * (theta - squashAngle)) +
        ripple4 * Math.cos(4 * (theta - squashAngle));
    }
    if (pinched > 0) {
      rho *=
        1 +
        WOBBLE * pinched * (Math.sin(3 * theta + time * 1.7) + 0.6 * Math.sin(5 * theta - time * 2.3));
    }
    let x = rho * cos;
    let y = rho * sin;

    // A hit flattens it along the normal, bulges it sideways and presses a flat patch into the
    // surface, which it stays on.
    if (Math.abs(squash) > 0.002) {
      const nx = input.squashNx;
      const ny = input.squashNy;
      let along = x * nx + y * ny;
      let across = -x * ny + y * nx;
      // The patch only forms as it flattens; stretching back past round it just touches.
      along = along * (1 - squash) - squash * R * (squash > 0 ? 1 + PATCH : 1);
      across *= 1 + squash * 0.5;
      along = Math.max(along, -R);
      x = along * nx - across * ny;
      y = along * ny + across * nx;
    }

    // A pinched ball sags, shortens along the pinch and spreads across it.
    if (squeeze > 0) {
      y += squeeze * SAG * R * ((y / R + 1) / 2);
      const along = x * axisX + y * axisY;
      const across = -x * axisY + y * axisX;
      const a = along * lengthScale;
      const c = across * sideScale;
      x = a * axisX - c * axisY;
      y = a * axisY + c * axisX;
      // Flat where it touches: no part goes past a surface holding it.
      for (const { nx, ny } of contacts) {
        const over = -(x * nx + y * ny) - radius;
        if (over > 0) {
          x += over * nx;
          y += over * ny;
        }
      }
    }

    xs.push(x);
    ys.push(Math.min(y, floorGap));
  }

  // The flats meet in corners where it is pinched; rounding them off is what makes it soft.
  if (squeeze > 0 || squash > 0.002) smooth(xs, ys, SMOOTHING);

  return { xs, ys };
}

/** The box round an outline, and the `clip-path` that cuts it out of that box. */
export function ballShape({ xs, ys }: BallOutline): BallShape {
  const left = Math.min(...xs);
  const top = Math.min(...ys);
  const width = Math.max(...xs) - left;
  const height = Math.max(...ys) - top;
  const points = xs.map((x, k) => `${(x - left).toFixed(2)} ${(ys[k] - top).toFixed(2)}`);
  return {
    path: `path("M${points.join("L")}Z")`,
    left,
    top,
    width,
    height,
  };
}
