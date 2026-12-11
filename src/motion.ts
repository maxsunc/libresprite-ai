// GPL-2.0-only. Pose guides are independent of the artist's document.
import { PNG } from "pngjs";
import { z } from "zod";
import { check, frame, point, preview, put } from "./pixels.js";

const name = z.string().regex(/^[A-Za-z][A-Za-z0-9_-]{0,31}$/);
const dimension = z.number().int().min(1).max(256);
const rootCoord = z.number().int().min(-32768).max(32767);
const pose = z
  .object({
    frame,
    durationMs: z.number().int().min(1).max(65535),
    landmarks: z.array(point.extend({ name })).min(1).max(32),
    root: z.object({ x: rootCoord, y: rootCoord }).strict().optional(),
  })
  .strict();
const plan = z
  .object({
    width: dimension,
    height: dimension,
    loop: z.boolean(),
    poses: z.array(pose).min(1).max(32),
    bones: z.array(z.object({ from: name, to: name }).strict()).max(32),
    contacts: z.array(z.object({ name, start: frame, end: frame }).strict()).max(32),
  })
  .strict();
export const motionInput = { template: z.enum(["idle", "walk", "stomp"]).optional(), plan: plan.optional() };
type Plan = z.infer<typeof plan>;
type Point = z.infer<typeof point>;

// Place the knee on the forward side of an equal-length two-link leg.
// The guides are integer positions, not a deformation of the sprite.
function knee(x: number, y: number, hipY: number) {
  const dx = x - 16,
    dy = y - hipY;
  const d = Math.hypot(dx, dy);
  const bend = Math.sqrt(Math.max(0, 6.75 ** 2 - d ** 2 / 4)) / d;
  return [Math.round(16 + dx / 2 + dy * bend), Math.round(hipY + dy / 2 - dx * bend)];
}

// Small editable side-view keys on a 32px canvas. Root travel is cumulative.
export function template(kind: "idle" | "walk" | "stomp"): Plan {
  // duration, hip Y, head X, near foot XY, far foot XY, travel
  const keys = {
    idle: [
      [300, 18, 16, 20, 29, 11, 29, 0],
      [200, 17, 16, 20, 29, 11, 29, 0],
      [260, 16, 17, 20, 29, 11, 29, 0],
      [200, 17, 17, 20, 29, 11, 29, 0],
    ],
    walk: [
      [100, 17, 17, 22, 29, 10, 29, 0],
      [80, 19, 17, 19, 29, 12, 27, 3],
      [90, 17, 17, 16, 29, 17, 25, 6],
      [80, 16, 17, 13, 29, 21, 27, 9],
      [100, 17, 17, 10, 29, 22, 29, 12],
      [80, 19, 17, 12, 27, 19, 29, 15],
      [90, 17, 17, 17, 25, 16, 29, 18],
      [80, 16, 17, 21, 27, 13, 29, 21],
    ],
    stomp: [
      [100, 17, 16, 20, 29, 11, 29, 0],
      [90, 19, 15, 20, 29, 11, 29, 0],
      [150, 16, 13, 21, 20, 11, 29, 0],
      [45, 16, 15, 23, 23, 11, 29, 0],
      [65, 20, 20, 24, 29, 11, 29, 0],
      [160, 19, 19, 24, 29, 11, 29, 0],
    ],
  } as const;
  const names = ["head", "hip", "near", "far", "nearKnee", "farKnee", "shoulder", "elbow", "wrist"];
  const armSwing = {
    idle: [-1, -1, 0, 0],
    walk: [-5, -4, -1, 3, 5, 4, 1, -3],
    stomp: [-1, 1, 5, 3, -4, -2],
  }[kind];
  const poses = keys[kind].map(([durationMs, hip, head, nx, ny, fx, fy, travel], frame) => ({
    frame,
    durationMs,
    root: { x: travel, y: 0 },
    landmarks: [
      [head, hip - 11],
      [16, hip],
      [nx, ny],
      [fx, fy],
      knee(nx, ny, hip),
      knee(fx, fy, hip),
      [head, hip - 7],
      [head + armSwing[frame]!, hip - 3 - Math.floor(Math.abs(armSwing[frame]!) / 2)],
      [head + armSwing[frame]! + 3, hip - Math.abs(armSwing[frame]!)],
    ].map(([x, y], i) => ({ name: names[i]!, x: x!, y: y! })),
  }));
  const end = poses.length - 1;
  return {
    width: 32,
    height: 32,
    loop: kind !== "stomp",
    poses,
    bones: [
      { from: "hip", to: "farKnee" },
      { from: "farKnee", to: "far" },
      { from: "hip", to: "nearKnee" },
      { from: "nearKnee", to: "near" },
      { from: "hip", to: "shoulder" },
      { from: "shoulder", to: "head" },
      { from: "shoulder", to: "elbow" },
      { from: "elbow", to: "wrist" },
    ],
    contacts:
      kind === "walk"
        ? [
            { name: "near", start: 0, end: 4 },
            { name: "far", start: 4, end: 7 },
          ]
        : [
            { name: "far", start: 0, end },
            { name: "near", start: 0, end: kind === "idle" ? end : 1 },
            ...(kind === "stomp" ? [{ name: "near", start: 4, end }] : []),
          ],
  };
}

function line(image: PNG, a: Point, b: Point, offset: number, color: number) {
  const n = Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y), 1);
  for (let i = 0; i <= n; i++)
    put(image, offset + a.x + Math.round(((b.x - a.x) * i) / n), a.y + Math.round(((b.y - a.y) * i) / n), color);
}

export function motion(args: { template?: "idle" | "walk" | "stomp"; plan?: Plan }) {
  check(!!args.template !== !!args.plan, "Choose a template or an explicit plan.");
  const guide = args.plan ?? template(args.template!);
  const { width, height, poses, bones, contacts, loop } = guide;
  check(width * height * poses.length <= 1048576 && width * poses.length <= 4096, "Split the pose strip.");
  const image = new PNG({ width: width * poses.length, height });
  const points = poses.map(({ landmarks }, i) => {
    const byName = new Map(landmarks.map((p) => [p.name, p]));
    check(byName.size === landmarks.length, "Duplicate landmark in pose.");
    for (const p of landmarks) check(p.x < width && p.y < height, "Landmark outside canvas.");
    for (const bone of bones) {
      const a = byName.get(bone.from),
        b = byName.get(bone.to);
      if (a && b) line(image, a, b, i * width, bone.to.startsWith("far") ? 0x62627aff : 0x8295caff);
    }
    for (const p of landmarks) {
      const planted = contacts.some((c) => c.name === p.name && c.start <= i && i <= c.end);
      put(image, i * width + p.x, p.y, planted ? 0x20c997ff : 0xff9933ff);
    }
    return byName;
  });
  const transitions = poses.slice(0, loop ? poses.length : -1).map((pose, i) => {
    const next = (i + 1) % poses.length;
    const paths = pose.landmarks.map(({ name, x, y }) => {
      const p = points[next]!.get(name);
      if (!p) return { name, unknown: true };
      const dx = p.x - x,
        dy = p.y - y;
      return { name, dx, dy, pixelsPerSecond: (Math.hypot(dx, dy) * 1000) / pose.durationMs };
    });
    return { step: i, next, closing: next === 0, paths };
  });
  const plants = contacts.map(({ name, start, end }) => {
    check(start <= end && end < poses.length, "Contact window outside playback steps.");
    const positions = poses.slice(start, end + 1).map(({ root }, i) => {
      const p = points[start + i]!.get(name);
      return root && p ? { x: root.x + p.x, y: root.y + p.y } : null;
    });
    const first = positions[0]!;
    const drift = positions.map((p) => (p && first ? Math.hypot(p.x - first.x, p.y - first.y) : null));
    return { name, start, end, drift, maxDrift: drift.includes(null) ? null : Math.max(...(drift as number[])) };
  });
  const scale = Math.min(
    4,
    Math.floor(1024 / image.width) || 1,
    Math.floor(Math.sqrt(1048576 / (image.width * height))),
  );
  return {
    source: "guide coordinates only",
    plan: guide,
    transitions,
    plants,
    scale,
    pngBase64: preview(image, scale),
  };
}
