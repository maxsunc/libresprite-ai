// GPL-2.0-only. Caller supplies text and palette, never a URL or editor data.
import { z } from "zod";
import { check, hex, patch, pixel, readPNG, rgba } from "./pixels.js";

const dimension = z.number().int().min(8).max(96);
export const candidateInput = {
  prompt: z.string().trim().min(1).max(1000),
  palette: z.array(hex).min(2).max(32),
  width: dimension,
  height: dimension,
  seed: z.number().int().min(-1).max(2147483647).default(-1),
};
const schema = z.object(candidateInput);

export async function candidate(port: number, input: z.infer<typeof schema>, signal: AbortSignal) {
  check(Number.isInteger(port) && port >= 1024 && port <= 65535, "Invalid local model port.");
  const colors = input.palette.map(rgba);
  check(
    colors.every((c) => (c & 255) === 255),
    "Use opaque palette entries.",
  );
  const { prompt, width, height, seed } = input;
  const factor = 512 / Math.max(width, height);
  const scaled = (n: number) => Math.max(64, Math.round((n * factor) / 8) * 8);
  const controller = new AbortController();
  const cancel = () => controller.abort();
  signal.throwIfAborted();
  signal.addEventListener("abort", cancel, { once: true });
  const timer = setTimeout(cancel, 90000);
  try {
    const response = await fetch("http://127.0.0.1:" + port + "/sdapi/v1/txt2img", {
      method: "POST",
      redirect: "error",
      signal: controller.signal,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        prompt,
        seed,
        width: scaled(width),
        height: scaled(height),
        batch_size: 1,
        n_iter: 1,
        save_images: false,
        do_not_save_samples: true,
        do_not_save_grid: true,
      }),
    });
    check(response.ok && response.body, "Local model failed with HTTP " + response.status);
    const reader = response.body.getReader(),
      chunks: Uint8Array[] = [];
    let bytes = 0;
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      bytes += value.length;
      check(bytes <= 8388608, "Local model reply exceeds 8 MiB.");
      chunks.push(value);
    }
    const data = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    check(
      Array.isArray(data?.images) && typeof data.images[0] === "string",
      "Expected a base64 PNG from the local model.",
    );
    const source = readPNG(data.images[0]);
    const keys = "ABCDEFGHIJKLMNOPQRSTUVWXYZ012345";
    const legend = Object.fromEntries(input.palette.map((color, i) => [keys[i]!, color]));
    const rows = Array.from({ length: height }, (_, y) => {
      let row = "";
      for (let x = 0; x < width; x++) {
        const c = pixel(
          source,
          Math.floor(((x + 0.5) * source.width) / width),
          Math.floor(((y + 0.5) * source.height) / height),
        );
        if ((c & 255) < 128) {
          row += ".";
          continue;
        }
        let best = Infinity,
          chosen = 0;
        for (const [i, p] of colors.entries()) {
          const d =
            ((c >>> 24) - (p >>> 24)) ** 2 +
            (((c >>> 16) & 255) - ((p >>> 16) & 255)) ** 2 +
            (((c >>> 8) & 255) - ((p >>> 8) & 255)) ** 2;
          if (d < best) {
            best = d;
            chosen = i;
          }
        }
        row += keys[chosen];
      }
      return row;
    });
    return { ...patch({ rows, colors: legend, scale: 4 }).result, rows, colors: legend, applied: false };
  } finally {
    clearTimeout(timer);
    controller.abort();
    signal.removeEventListener("abort", cancel);
  }
}
