import { ballAt, ballScale, ballTrail, flyBall, restingBall } from './rail-ball';

describe('rail ball', () => {
  const DOT = 14;

  it('ends at rest, exactly on the target and round', () => {
    const path = flyBall(restingBall(0), 166, DOT);
    expect(path.frames.at(-1)).toEqual(restingBall(166));
  });

  it('starts from the state it is given', () => {
    const start = { center: 40, velocity: 300, squish: 0.2, squishVelocity: -1 };
    expect(flyBall(start, 166, DOT).frames[0]).toEqual(start);
  });

  it('overshoots a little and settles within a second', () => {
    const path = flyBall(restingBall(0), 166, DOT);
    const furthest = Math.max(...path.frames.map((f) => f.center));
    expect(furthest).toBeGreaterThan(166);
    expect(furthest - 166).toBeLessThan(166 * 0.1);
    expect((path.frames.length - 1) * path.frameMs).toBeLessThan(1000);
  });

  it('flies the same way in both directions', () => {
    const down = flyBall(restingBall(0), 100, DOT).frames;
    const up = flyBall(restingBall(100), 0, DOT).frames;
    expect(up).toHaveLength(down.length);
    up.forEach((frame, i) => {
      expect(frame.center).toBeCloseTo(100 - down[i].center, 6);
      expect(frame.squish).toBeCloseTo(down[i].squish, 6);
    });
  });

  it('keeps the shape within its limits on a long jump', () => {
    const path = flyBall(restingBall(0), 2000, DOT);
    for (const frame of path.frames) {
      const { along } = ballScale(frame);
      expect(along).toBeLessThan(2);
      expect(along).toBeGreaterThan(0.5);
    }
  });

  it('deforms less on a short hop than on a long jump', () => {
    const longest = (dist: number) =>
      Math.max(...flyBall(restingBall(0), dist, DOT).frames.map((f) => ballScale(f).along));
    expect(longest(40)).toBeLessThan(longest(166));
  });

  it('keeps the area of the ball', () => {
    const { along, across } = ballScale({ ...restingBall(0), squish: 0.4 });
    expect(along * across).toBeCloseTo(1, 10);
  });

  it('grows the tail with speed, on the side the ball comes from', () => {
    const down = ballTrail({ ...restingBall(0), velocity: 1000 }, DOT);
    const up = ballTrail({ ...restingBall(0), velocity: -1000 }, DOT);
    expect(down.length).toBeGreaterThan(
      ballTrail({ ...restingBall(0), velocity: 300 }, DOT).length,
    );
    expect(down.length).toBeLessThanOrEqual(6 * DOT);
    expect([down.behind, up.behind]).toEqual([-1, 1]);
    expect(down.strength).toBe(1);
    expect(ballTrail(restingBall(0), DOT)).toMatchObject({ length: 0, strength: 0 });
  });

  it('reads a state between two frames, and the rest after the end', () => {
    const path = flyBall(restingBall(0), 166, DOT);
    const [a, b] = path.frames;
    expect(ballAt(path, path.frameMs / 2).center).toBeCloseTo((a.center + b.center) / 2, 10);
    expect(ballAt(path, -5)).toEqual(a);
    expect(ballAt(path, 1e6)).toEqual(restingBall(166));
  });
});
