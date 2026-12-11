// GPL-2.0-only
import { createHash } from "node:crypto";
import { constants } from "node:fs";
import { open, realpath } from "node:fs/promises";
import path from "node:path";
import { PNG } from "pngjs";
import { z } from "zod";
import { BridgeError, type BridgeResult } from "./bridge-client.js";
import {
  check,
  coord,
  fits,
  frame,
  grid,
  hex,
  id,
  palette,
  pixel,
  point,
  preview,
  put,
  readPNG,
  rect,
  size,
  type Raster,
  type Region,
} from "./pixels.js";

export type Request = (method: string, args: BridgeResult) => Promise<BridgeResult>;
const key = z.string().regex(/^[a-zA-Z0-9_-]{1,64}$/);
const cell = z.number().int().min(1).max(16);
const part = rect.extend({ name: key, rule: z.enum(["translate", "redraw", "fixed"]) });
const guide = z
  .object({
    path: z.string().min(1).max(1024),
    frame,
    cell: cell.default(1),
    facing: z.string().max(64).optional(),
    light: z.string().max(128).optional(),
    groundY: coord.optional(),
    roles: z
      .array(z.object({ name: key, color: hex }).strict())
      .max(64)
      .optional(),
    anchors: z
      .array(point.extend({ name: key }))
      .max(64)
      .optional(),
    parts: z.array(part).max(32).optional(),
  })
  .strict();
const record = z
  .object({ version: z.literal(1), guide, width: size, height: size, sha256: z.string().regex(/^[0-9a-f]{64}$/) })
  .strict();
export const referenceInput = { name: key, capture: guide.optional() };
const referenceSchema = z.object(referenceInput);

function validate(g: z.infer<typeof guide>, image: Raster) {
  check(g.groundY === undefined || g.groundY < image.height, "Ground outside canvas.");
  for (const list of [g.roles, g.anchors, g.parts])
    if (list)
      check(new Set(list.map((item) => item.name)).size === list.length, "Use unique names within each list.");
  for (const p of g.parts ?? []) check(fits(image, p), "Part outside canvas.");
  for (const p of g.anchors ?? []) check(p.x < image.width && p.y < image.height, "Anchor outside canvas.");
}

// Flat names, exclusive creation and bounded reads. All artwork decoding remains
// behind preview_asset, including its native path checks and detached rendering.
async function load(filename: string) {
  const file = await open(
    filename,
    constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0),
  );
  try {
    const info = await file.stat();
    check(
      info.isFile() && info.nlink === 1 && info.size <= 65536 && (await realpath(filename)) === filename,
      "Expected a regular reference file in the artwork root.",
    );
    const data = Buffer.alloc(65537);
    let bytesRead = 0;
    while (bytesRead < data.length) {
      const chunk = await file.read(data, bytesRead, data.length - bytesRead, bytesRead);
      if (!chunk.bytesRead) break;
      bytesRead += chunk.bytesRead;
    }
    check(bytesRead === info.size, "Reference changed during read.");
    return record.parse(JSON.parse(data.toString("utf8", 0, bytesRead)));
  } finally {
    await file.close();
  }
}

export async function reference(root: string, input: z.infer<typeof referenceSchema>, request: Request) {
  const basename = "sprite-" + key.parse(input.name) + ".json";
  const directory = await realpath(root);
  const filename = path.join(directory, basename);
  const saved = input.capture ? undefined : await load(filename);
  const g = saved?.guide ?? input.capture!;
  const result = await request("preview_asset", { path: g.path, frame: g.frame, scale: 1 });
  if (result.status === "deferred" || result.status === "conflict") return result;
  check(typeof result.pngBase64 === "string", "Missing reference preview.");
  const image = readPNG(result.pngBase64);
  const sha256 = createHash("sha256").update(image.data).digest("hex");
  const { width, height } = image;
  const profile = saved ?? { version: 1, guide: g, width, height, sha256 };
  const stale = profile.width !== width || profile.height !== height || sha256 !== profile.sha256;
  if (!stale) validate(g, image);
  if (!saved) {
    const encoded = JSON.stringify(profile);
    check(Buffer.byteLength(encoded) <= 65536, "Reference too large.");
    const file = await open(filename, "wx", 0o600);
    try {
      await file.writeFile(encoded);
    } finally {
      await file.close();
    }
  }
  return {
    profile,
    file: basename,
    stale,
    currentSha256: sha256,
    currentPalette: palette(image),
    grid: grid(image, g.cell),
    pngBase64: result.pngBase64,
  };
}

export const reviewInput = {
  documentId: id,
  layerId: id.optional(),
  fromFrame: frame,
  toFrame: frame,
  region: rect,
  radius: z.number().int().min(0).max(16).default(3),
  cell: cell.default(1),
  view: z.enum(["color", "silhouette", "values"]).optional(),
  scale: z.number().int().min(1).max(16).default(4),
};
const reviewSchema = z.object(reviewInput);
type Review = z.infer<typeof reviewSchema>;

function distance(a: Raster, b: Raster, r: Region, dx: number, dy: number) {
  let changed = 0;
  for (let y = r.y; y < r.y + r.height; y++)
    for (let x = r.x; x < r.x + r.width; x++) if (pixel(a, x, y) !== pixel(b, x + dx, y + dy)) changed++;
  return changed;
}

function displayed(color: number, view: Review["view"]) {
  if (!color || !view || view === "color") return color;
  const alpha = color & 255;
  if (view === "silhouette") return 0x25253500 + alpha;
  // Three display values, with Rec. 709 weights applied to encoded RGB.
  const brightness = 0.2126 * (color >>> 24) + 0.7152 * ((color >>> 16) & 255) + 0.0722 * ((color >>> 8) & 255);
  const level = brightness < 85 ? 40 : brightness < 170 ? 135 : 230;
  return level * 0x01010100 + alpha;
}

export function compare(
  a: Raster,
  b: Raster,
  {
    region: r,
    radius,
    cell,
    scale,
    view = "color",
  }: Pick<Review, "region" | "radius" | "cell" | "scale" | "view">,
) {
  const { width, height } = r;
  check(
    a.width === b.width && a.height === b.height && fits(a, r),
    "Expected matching canvases and in-bounds region.",
  );
  check(width * height * (2 * radius + 1) ** 2 <= 8388608, "Reduce region or search radius.");
  check((width * 3 + 2) * height * scale ** 2 <= 1048576, "Reduce region or preview scale.");
  const candidates = [];
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      if (!fits(b, { ...r, x: r.x + dx, y: r.y + dy })) continue;
      candidates.push({ dx, dy, changed: distance(a, b, r, dx, dy) });
    }
  }
  const stationary = candidates.find((c) => !c.dx && !c.dy)!;
  candidates.sort((u, v) => u.changed - v.changed);
  const best = candidates[0]!;
  const first = pixel(a, r.x, r.y);
  let textured = false,
    visible = 0;
  for (let y = r.y; y < r.y + height; y++)
    for (let x = r.x; x < r.x + width; x++) {
      const color = pixel(a, x, y);
      if (color !== first) textured = true;
      if (color) visible++;
    }
  const reason = !radius
    ? "fixed"
    : !textured
      ? "uniform"
      : candidates[1]?.changed === best.changed
        ? "ambiguous"
        : best.changed > visible / 2
          ? "weak"
          : null;
  const match = reason ? stationary : best;
  const png = new PNG({ width: width * 3 + 2, height });
  const changedAt = [];
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const bx = r.x + x + match.dx,
        by = r.y + y + match.dy;
      const before = pixel(a, r.x + x, r.y + y),
        after = pixel(b, bx, by);
      put(png, x, y, displayed(before, view));
      put(png, x + width + 1, y, displayed(after, view));
      if (before !== after) {
        put(png, x + 2 * width + 2, y, 0xff497aff);
        if (changedAt.length < 32) changedAt.push({ x: bx, y: by });
      }
    }
  const base = palette(a),
    next = palette(b);
  return {
    region: r,
    alignment: reason ?? "matched",
    offset: reason ? null : { dx: best.dx, dy: best.dy },
    stationaryChanges: stationary.changed,
    displayedChanges: match.changed,
    changedAt,
    runnerUpChanges: candidates[1]?.changed ?? null,
    grid: grid(b, cell),
    newColors: base && next ? next.filter((c) => !base.includes(c)) : null,
    view,
    panels: ["reference", "candidate", "difference"],
    scale,
    pngBase64: preview(png, scale),
  };
}

export async function review(input: Review, request: Request) {
  const { documentId, layerId, fromFrame, toFrame } = input;
  const render = (frame: number) =>
    request(layerId ? "render_layer" : "render", { documentId, layerId, frame, scale: 1 });
  const a = await render(fromFrame);
  if (a.status === "deferred" || a.status === "conflict") return a;
  const b = await render(toFrame);
  if (b.status === "deferred" || b.status === "conflict") return b;
  if (
    typeof a.sessionId !== "string" ||
    a.sessionId !== b.sessionId ||
    typeof a.revision !== "number" ||
    a.revision !== b.revision ||
    a.documentId !== documentId ||
    b.documentId !== documentId
  )
    throw new BridgeError("STALE_REVIEW", "Session, document or revision changed. Inspect again.");
  check(typeof a.pngBase64 === "string" && typeof b.pngBase64 === "string", "Missing native preview.");
  return {
    documentId,
    layerId,
    fromFrame,
    toFrame,
    sessionId: a.sessionId,
    revision: a.revision,
    ...compare(readPNG(a.pngBase64), readPNG(b.pngBase64), input),
  };
}
