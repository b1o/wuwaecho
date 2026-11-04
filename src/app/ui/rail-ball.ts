/**
 * The physics of the rail's ball. One spring pulls the center to the target. A second,
 * looser spring chases a stretch: the ball gets longer with speed and with the pull that
 * speeds it up, and flatter with the braking that stops it. The shape lags behind, so the
 * ball flies long, lands flat, and wobbles round again.
 */

/** The ball on one axis: where its center is, and how it deforms. */
export interface BallState {
  /** The center, in px from the list's start edge. */
  center: number;
  /** px per second along the rail. */
  velocity: number;
  /** The log of the stretch along the rail: 0 is round, above 0 is long, below 0 is flat. */
  squish: number;
  /** The change of `squish` per second. */
  squishVelocity: number;
}

/** States one frame apart. The first is the start, and the last rests on the target. */
export interface BallPath {
  frames: BallState[];
  frameMs: number;
}

/** The center spring: about 0.25 s to the target, and an overshoot of 5% of the distance. */
const MOVE_RATE = 14; // rad/s
const MOVE_DAMPING = 0.68;
/** The shape spring: faster and looser than the center, so the ball jiggles as it settles. */
const SQUISH_RATE = 30; // rad/s
const SQUISH_DAMPING = 0.3;
/** The stretch per speed, in seconds per diameter. */
const SQUISH_PER_SPEED = 0.002;
/** The stretch per pull toward the target (or flattening per braking), in s² per diameter. */
const SQUISH_PER_PULL = 0.0006;
/** The limits of the stretch the shape chases: 1.57 times as long, or 0.67 times as flat. */
const MAX_SQUISH = 0.45;
const MIN_SQUISH = -0.4;
/** The shape spring overshoots its goal; on a long jump it stops at 1.8 or 0.6 times. */
const MAX_SHAPE = Math.log(1.8);
const MIN_SHAPE = Math.log(0.6);

const STEPS_PER_FRAME = 4;
const FRAME_MS = 1000 / 60;
const STEP_S = FRAME_MS / 1000 / STEPS_PER_FRAME;
/** A path never runs longer than this, whatever the springs do. */
const MAX_MS = 2000;

/** A ball at rest on `center`. */
export function restingBall(center: number): BallState {
  return { center, velocity: 0, squish: 0, squishVelocity: 0 };
}

/** The flight from `start` to a rest on `target`, for a ball `diameter` px wide. */
export function flyBall(start: BallState, target: number, diameter: number): BallPath {
  const frames: BallState[] = [start];
  const toward = Math.sign(target - start.center) || 1;
  let { center, velocity, squish, squishVelocity } = start;
  const maxFrames = Math.ceil(MAX_MS / FRAME_MS);

  while (frames.length < maxFrames) {
    for (let step = 0; step < STEPS_PER_FRAME; step++) {
      const pull = -(MOVE_RATE ** 2) * (center - target) - 2 * MOVE_DAMPING * MOVE_RATE * velocity;
      velocity += pull * STEP_S;
      center += velocity * STEP_S;

      const stretch =
        (SQUISH_PER_SPEED * Math.abs(velocity) + SQUISH_PER_PULL * pull * toward) / diameter;
      const goal = Math.min(MAX_SQUISH, Math.max(MIN_SQUISH, stretch));
      const shape =
        -(SQUISH_RATE ** 2) * (squish - goal) - 2 * SQUISH_DAMPING * SQUISH_RATE * squishVelocity;
      squishVelocity += shape * STEP_S;
      squish += squishVelocity * STEP_S;
      if (squish > MAX_SHAPE || squish < MIN_SHAPE) {
        squish = Math.min(MAX_SHAPE, Math.max(MIN_SHAPE, squish));
        squishVelocity = 0;
      }
    }
    if (settled(center - target, velocity, squish, squishVelocity)) break;
    frames.push({ center, velocity, squish, squishVelocity });
  }

  frames.push(restingBall(target));
  return { frames, frameMs: FRAME_MS };
}

/** The ball `ms` into a path, between its frames; the rest state after its end. */
export function ballAt(path: BallPath, ms: number): BallState {
  const { frames, frameMs } = path;
  const at = Math.max(0, ms / frameMs);
  const i = Math.floor(at);
  if (i >= frames.length - 1) return frames[frames.length - 1];
  const a = frames[i];
  const b = frames[i + 1];
  const t = at - i;
  return {
    center: a.center + (b.center - a.center) * t,
    velocity: a.velocity + (b.velocity - a.velocity) * t,
    squish: a.squish + (b.squish - a.squish) * t,
    squishVelocity: a.squishVelocity + (b.squishVelocity - a.squishVelocity) * t,
  };
}

/** The scale of the ball along the rail and across it. The area stays the same. */
export function ballScale(state: BallState): { along: number; across: number } {
  return { along: Math.exp(state.squish), across: Math.exp(-state.squish) };
}

/** The tail is as long as this much of the flight, up to TRAIL_MAX diameters. */
const TRAIL_S = 0.07;
const TRAIL_MAX = 6;
/** The tail is fully strong from this speed, in diameters per second. */
const TRAIL_FULL_SPEED = 40;

/**
 * The comet tail behind the ball: its length in px, how strong it is (0 to 1), and the
 * side it trails on (1 is toward the end of the rail, -1 toward its start).
 */
export function ballTrail(
  state: BallState,
  diameter: number,
): { length: number; strength: number; behind: 1 | -1 } {
  const speed = Math.abs(state.velocity);
  return {
    length: Math.min(TRAIL_MAX * diameter, speed * TRAIL_S),
    strength: Math.min(1, speed / diameter / TRAIL_FULL_SPEED),
    behind: state.velocity > 0 ? -1 : 1,
  };
}

/** Closer than the eye can see: under 0.1 px off, and under 0.5% out of round. */
function settled(
  offset: number,
  velocity: number,
  squish: number,
  squishVelocity: number,
): boolean {
  return (
    Math.abs(offset) < 0.1 &&
    Math.abs(velocity) < 5 &&
    Math.abs(squish) < 0.005 &&
    Math.abs(squishVelocity) < 0.2
  );
}
