"use client";

// The animated Nekonomi cat (Issue #21). It moves between idle and its shape's
// pose (fit cats play, chubby ones nap), or sits by its bowl meowing when it's
// hungry. With "reduce motion" on, it shows a still frame of what it's doing.
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import type { CatCoat } from "./coats";
import { describeCat, restingPose, shapePose, type Pose, type ShapeStep } from "./cat-state";
import { HEIGHT, PALETTES, WIDTH, catFrames, toRuns } from "./pixels";

// How long the cat spends idle, then in its shape's pose, before switching.
const IDLE_MS = 7000;
const ACTIVE_MS = 8000;

const MOTION_QUERY = "(prefers-reduced-motion: reduce)";
function subscribeMotion(onChange: () => void) {
  const query = window.matchMedia(MOTION_QUERY);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}
function useReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribeMotion,
    () => window.matchMedia(MOTION_QUERY).matches,
    // The server can't know; start still and animate once in the browser.
    () => true
  );
}

export function CatSprite({
  name,
  coat,
  shape,
  level,
  scale = 4,
  pose: fixedPose,
}: {
  name: string;
  coat: CatCoat;
  shape: ShapeStep;
  level: 0 | 1 | 2 | 3;
  // Pixels on screen per pixel of art.
  scale?: number;
  // Always this pose (e.g. eating, Issue #25), instead of the usual routine.
  pose?: Pose;
}) {
  const reduced = useReducedMotion();
  const resting = fixedPose ?? restingPose(level, shape);
  const [state, setState] = useState<{ pose: Pose; frame: number }>({ pose: resting, frame: 0 });

  // Start over when what the cat should be doing changes (fed, new shape).
  const [seen, setSeen] = useState(resting);
  if (seen !== resting) {
    setSeen(resting);
    setState({ pose: resting, frame: 0 });
  }

  useEffect(() => {
    if (reduced) return;
    // Hungry and fixed cats keep one pose; otherwise idle ↔ the shape's pose.
    const routine: Pose[] =
      fixedPose || level === 0 ? [resting] : shapePose(shape) === "idle" ? ["idle"] : ["idle", shapePose(shape)];
    let routineIndex = routine.indexOf(resting) === -1 ? 0 : routine.indexOf(resting);
    let pose = routine[routineIndex];
    let frame = 0;
    let inPose = 0;
    let timer: ReturnType<typeof setTimeout>;

    const tick = () => {
      const frames = catFrames(pose, shape);
      const ms = frames[frame].ms;
      timer = setTimeout(() => {
        inPose += ms;
        frame = (frame + 1) % frames.length;
        // Switch pose at the end of a loop, once it's had its turn.
        const turn = pose === "idle" ? IDLE_MS : ACTIVE_MS;
        if (frame === 0 && routine.length > 1 && inPose >= turn) {
          routineIndex = (routineIndex + 1) % routine.length;
          pose = routine[routineIndex];
          inPose = 0;
        }
        setState({ pose, frame });
        tick();
      }, ms);
    };
    tick();
    return () => clearTimeout(timer);
  }, [reduced, fixedPose, level, shape, resting]);

  const pose = reduced ? resting : state.pose;
  const frames = catFrames(pose, shape);
  const current = frames[reduced ? 0 : Math.min(state.frame, frames.length - 1)];
  const palette = PALETTES[coat];
  const runs = useMemo(() => toRuns(current.grid), [current]);
  const label = describeCat(name, coat, shape, level);

  return (
    <div className="relative inline-block" style={{ width: WIDTH * scale, height: HEIGHT * scale }}>
      <svg
        role="img"
        aria-label={label}
        width={WIDTH * scale}
        height={HEIGHT * scale}
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        shapeRendering="crispEdges"
      >
        <title>{label}</title>
        {runs.map((r, i) => (
          <rect
            key={i}
            x={r.x}
            y={r.y}
            width={r.w}
            height={1}
            fill={palette[r.key]}
            opacity={r.key === "g" ? 0.35 : undefined}
          />
        ))}
      </svg>
      {current.say && (
        <span
          aria-hidden
          className="absolute rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-800 shadow"
          style={{ left: WIDTH * scale * 0.52, top: HEIGHT * scale * 0.02 }}
        >
          {current.say}
        </span>
      )}
    </div>
  );
}
