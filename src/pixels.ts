// GPL-2.0-only. RGBA samples are 0xRRGGBBAA, independent of native packing.
import { PNG } from "pngjs";
import { z } from "zod";

export const coord = z.number().int().min(0).max(1023);
export const size = z.number().int().min(1).max(1024);
export const frame = z.number().int().min(0).max(255);
export const id = z.number().int().min(1).max(2147483647);
export const hex = z.string().regex(/^#[0-9a-fA-F]{6}([0-9a-fA-F]{2})?$/);
export const point = z.object({ x: coord, y: coord }).strict();
export const rect = point.extend({ width: size, height: size });
export type Region = z.infer<typeof rect>;
export type Raster = Pick<PNG, "width" | "height" | "data">;

export function check(ok: unknown, message: string): asserts ok {
  if (!ok) throw new Error(message);
}

export function readPNG(data: string): Raster {
  check(data.length <= 8_388_608, "PNG too large.");
  const buffer = Buffer.from(data, "base64");
  check(
    buffer.length >= 33 &&
      buffer.toString("ascii", 12, 16) === "IHDR" &&
      size.safeParse(buffer.readUInt32BE(16)).success &&
      size.safeParse(buffer.readUInt32BE(20)).success &&
      buffer[28] === 0,
    "Expected a non-interlaced PNG up to 1024×1024.",
  );
  const png = PNG.sync.read(buffer);
  for (let i = 0; i < png.data.length; i += 4) if (!png.data[i + 3]) png.data.writeUInt32BE(0, i);
  return png;
}

export function pixel(p: Raster, x: number, y: number): number {
  return p.data.readUInt32BE(4 * (y * p.width + x));
}

export function put(p: Raster, x: number, y: number, color: number): void {
  p.data.writeUInt32BE(color, 4 * (y * p.width + x));
}

export function rgba(value: string): number {
  return parseInt(value.slice(1) + (value.length === 7 ? "ff" : ""), 16);
}

export function fits(image: Raster, r: Region): boolean {
  return r.x >= 0 && r.y >= 0 && r.x + r.width <= image.width && r.y + r.height <= image.height;
}

export function preview(p: Raster, scale = 1) {
  check(p.width * p.height * scale * scale <= 1048576, "Preview exceeds 1,048,576 pixels.");
  const png = new PNG({ width: p.width * scale, height: p.height * scale });
  for (let y = 0; y < png.height; y++)
    for (let x = 0; x < png.width; x++) put(png, x, y, pixel(p, Math.floor(x / scale), Math.floor(y / scale)));
  return PNG.sync.write(png).toString("base64");
}

export function palette(image: Raster) {
  const colors = new Set<number>();
  for (let i = 0; i < image.data.length; i += 4) {
    const c = image.data.readUInt32BE(i);
    if (c) colors.add(c);
    if (colors.size > 256) return null;
  }
  return [...colors].map((c) => "#" + c.toString(16).padStart(8, "0"));
}

export function grid(image: Raster, cell: number) {
  let mixed = 0;
  for (let y = 0; y < image.height; y += cell) {
    cellLoop: for (let x = 0; x < image.width; x += cell) {
      const color = pixel(image, x, y);
      for (let j = y; j < Math.min(y + cell, image.height); j++)
        for (let i = x; i < Math.min(x + cell, image.width); i++)
          if (pixel(image, i, j) !== color) {
            mixed++;
            continue cellLoop;
          }
    }
  }
  return { cell, mixed, partialEdges: !!(image.width % cell || image.height % cell) };
}

export const patchInput = {
  rows: z
    .array(
      z
        .string()
        .min(1)
        .max(128)
        .regex(/^[a-zA-Z0-9.\-]+$/),
    )
    .min(1)
    .max(128),
  colors: z.record(z.string().regex(/^[a-zA-Z0-9]$/), hex),
  scale: z.number().int().min(1).max(8).default(4),
  prepare: z
    .object({
      documentId: id,
      expectedRevision: id,
      placements: z
        .array(point.extend({ layerId: id, frame }))
        .min(1)
        .max(256),
    })
    .strict()
    .optional(),
};
const patchSchema = z.object(patchInput);
export function patch(input: z.infer<typeof patchSchema>) {
  const { rows, colors, scale, prepare } = input;
  const width = rows[0]!.length,
    height = rows.length;
  const image = new PNG({ width, height });
  const samples: { x: number; y: number; r: number; g: number; b: number; a: number }[] = [];
  let erased = 0;
  for (const [y, row] of rows.entries()) {
    check(row.length === width, "All rows must have equal width.");
    for (const [x, key] of [...row].entries()) {
      if (key === ".") continue;
      check(key === "-" || Object.hasOwn(colors, key), "Unknown color key " + key);
      const color = key === "-" ? 0 : rgba(colors[key]!);
      check(key === "-" || color & 255, "Use '-' to erase.");
      if (!color) erased++;
      put(image, x, y, color);
      samples.push({ x, y, r: color >>> 24, g: (color >>> 16) & 255, b: (color >>> 8) & 255, a: color & 255 });
    }
  }
  check(samples.length, "Patch leaves every pixel untouched.");
  const result = {
    width,
    height,
    erased,
    painted: samples.length - erased,
    scale,
    pngBase64: preview(image, scale),
  };
  if (!prepare) return { result };
  check(samples.length * prepare.placements.length <= 16384, "Split patches above 16,384 expanded pixels.");
  const targets = new Set<string>();
  const edits = prepare.placements.map(({ layerId, frame, x, y }) => {
    const key = layerId + "/" + frame;
    check(!targets.has(key), "Use one placement per layer and frame.");
    targets.add(key);
    check(x + width <= 1024 && y + height <= 1024, "Placement exceeds maximum canvas.");
    return { layerId, frame, pixels: samples.map((p) => ({ ...p, x: x + p.x, y: y + p.y })) };
  });
  return { result, operation: { method: "edit_pixels", label: "Sprite patch", edits } };
}
