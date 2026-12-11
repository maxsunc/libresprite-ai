import assert from "node:assert/strict";
import { test } from "node:test";
import { createServer as httpServer } from "node:http";
import { mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { PNG } from "pngjs";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { registerArtTools } from "../art-tools.js";
import { compare, reference, review, type Request } from "../sprite-review.js";
import { motion, template } from "../motion.js";
import { patch, pixel, preview, put, readPNG } from "../pixels.js";

const drawing = { rows: ["AB.", ".-A"], colors: { A: "#012345", B: "#bb33dd88" }, scale: 2 };
const target = { documentId: 5, expectedRevision: 7, placements: [{ layerId: 9, frame: 0, x: 1, y: 2 }] };

test("patch maps roles, preserves holes and separates explicit erasures", () => {
  const { result, operation } = patch({ ...drawing, prepare: target });
  assert.equal(result.erased, 1);
  assert.equal(result.painted, 3);
  assert.deepEqual(operation!.edits[0]!.pixels, [
    { x: 1, y: 2, r: 1, g: 35, b: 69, a: 255 },
    { x: 2, y: 2, r: 187, g: 51, b: 221, a: 136 },
    { x: 2, y: 3, r: 0, g: 0, b: 0, a: 0 },
    { x: 3, y: 3, r: 1, g: 35, b: 69, a: 255 },
  ]);
  const image = readPNG(result.pngBase64);
  assert.equal(pixel(image, 2, 1), 0xbb33dd88);
  assert.equal(pixel(image, 5, 0), 0);
  for (const rows of [["XX"], ["AB", "A"], [".."]]) assert.throws(() => patch({ ...drawing, rows }));
  assert.throws(
    () => patch({ ...drawing, prepare: { ...target, placements: Array(2).fill(target.placements[0]) } }),
    /one placement/,
  );
  assert.throws(
    () =>
      patch({
        ...drawing,
        rows: Array(128).fill("A".repeat(128)),
        prepare: { ...target, placements: Array(2).fill(target.placements[0]) },
      }),
    /16,384/,
  );
});

test("alignment follows movement, detects a single changed cell and abstains for weak or tied matches", () => {
  const a = new PNG({ width: 16, height: 16 }),
    b = new PNG({ width: 16, height: 16 });
  const options = { region: { x: 4, y: 4, width: 4, height: 4 }, radius: 3, cell: 2, scale: 1 };
  for (let i = 0; i < 4; i++) {
    put(a, 4 + i, 4 + i, 0xee3355ff);
    put(b, 5 + i, 2 + i, 0xee3355ff);
  }
  const matched = compare(a, b, options);
  assert.deepEqual(matched.offset, { dx: 1, dy: -2 });
  assert.equal(matched.displayedChanges, 0);
  assert.equal(matched.stationaryChanges, 5);
  put(b, 6, 3, 0x112233ff);
  const change = compare(a, b, options);
  assert.deepEqual(change.changedAt, [{ x: 6, y: 3 }]);
  assert.deepEqual(change.newColors, ["#112233ff"]);
  assert.equal(change.grid.mixed, 4);
  for (const view of ["silhouette", "values"] as const) {
    const simple = compare(a, b, { ...options, view });
    assert.deepEqual(simple.changedAt, change.changedAt);
    const value = pixel(readPNG(simple.pngBase64), 0, 0);
    assert.equal(value, view === "silhouette" ? 0x252535ff : 0x878787ff);
  }
  assert.equal(pixel(readPNG(change.pngBase64), 11, 1), 0xff497aff);
  assert.equal(compare(a, b, { ...options, radius: 0 }).alignment, "fixed");
  b.data.fill(0);
  assert.equal(compare(a, b, options).alignment, "ambiguous");
  assert.equal(compare(b, b, options).alignment, "uniform");
  put(b, 4, 4, 0xee3355ff);
  assert.equal(compare(a, b, { ...options, region: { x: 0, y: 0, width: 16, height: 16 } }).alignment, "weak");
  assert.throws(() => compare(a, b, { ...options, region: { ...options.region, width: 24 } }), /bounds/);
});

test("render pairs require consistent revisions, sessions and document identities", async () => {
  const opts = {
    documentId: 5,
    fromFrame: 0,
    toFrame: 1,
    layerId: 9,
    region: { x: 0, y: 0, width: 3, height: 2 },
    radius: 0,
    scale: 1,
    cell: 1,
  };
  const snap = { documentId: 5, sessionId: "abc", revision: 2, pngBase64: patch(drawing).result.pngBase64 };
  for (const newer of [{ sessionId: "new" }, { revision: 3 }, { documentId: 6 }]) {
    await assert.rejects(
      review(opts, async (method, p) => {
        assert.equal(method, "render_layer");
        return p.frame === 0 ? snap : { ...snap, ...newer };
      }),
      /Inspect again/,
    );
  }
  const busy = { status: "deferred", applied: false };
  assert.deepEqual(await review(opts, async () => busy), busy);
  assert.equal((await review(opts, async () => snap)).displayedChanges, 0);
});

test("a saved reference survives a session, flags drift and refuses overwrite, malformed files and symlinks", async () => {
  const root = await mkdtemp(path.join(tmpdir(), "art-record-"));
  try {
    const input = {
      name: "courier",
      capture: { path: "master.ase", frame: 0, cell: 2, anchors: [{ name: "cap", x: 1, y: 1 }] },
    };
    const stub: Request = async (method, args) => {
      assert.equal(method, "preview_asset");
      assert.equal(args.path, input.capture.path);
      return { sessionId: "old", pngBase64: patch(drawing).result.pngBase64 };
    };
    const captured = await reference(root, input, stub);
    assert.equal(captured.stale, false);
    const filename = path.join(root, "sprite-courier.json");
    assert.ok(!(await readFile(filename, "utf8")).includes("sessionId"));
    await assert.rejects(reference(root, input, stub), /EEXIST/);
    assert.equal((await reference(root, { name: "courier" }, stub)).stale, false);
    const altered = await reference(root, { name: "courier" }, async () => ({
      sessionId: "new",
      pngBase64: patch({ ...drawing, colors: { ...drawing.colors, A: "#ffffff" } }).result.pngBase64,
    }));
    assert.equal(altered.stale, true);
    await assert.rejects(reference(root, { ...input, name: "../evil" }, stub));
    await assert.rejects(
      reference(root, { name: "bad", capture: { ...input.capture, groundY: 900 } }, stub),
      /outside/,
    );
    if (process.platform !== "win32") {
      await symlink(filename, path.join(root, "sprite-link.json"));
      await assert.rejects(reference(root, { name: "link" }, stub));
    }
    await writeFile(filename, "{}");
    await assert.rejects(reference(root, { name: "courier" }, stub));
  } finally {
    await rm(root, { force: true, recursive: true });
  }
});

test("motion separates world contacts from local trajectories and one-shots from loops", () => {
  const plan = template("walk");
  const walk = motion({ plan });
  assert.equal(walk.plants[0]?.maxDrift, 0);
  assert.equal(walk.plants[1]?.maxDrift, 0);
  assert.ok(walk.plan.bones.some((b) => b.to === "nearKnee"));
  assert.equal(pixel(readPNG(walk.pngBase64), 22 * walk.scale, 29 * walk.scale), 0x20c997ff);
  assert.equal(walk.transitions.at(-1)?.closing, true);
  assert.equal(walk.transitions[0]?.paths[2]?.pixelsPerSecond, 30);
  plan.poses[1]!.root!.x++;
  assert.equal(motion({ plan }).plants[0]?.maxDrift, 1);
  delete plan.poses[2]!.root;
  assert.equal(motion({ plan }).plants[0]?.maxDrift, null);
  plan.poses[1]!.landmarks.pop();
  assert.equal(motion({ plan }).transitions[0]!.paths.at(-1)!.unknown, true);
  assert.equal(motion({ template: "stomp" }).transitions.length, 5);
  assert.equal(motion({ template: "idle" }).transitions.length, 4);
  assert.throws(() => motion({}), /Choose/);
  assert.throws(() => motion({ plan, template: "idle" }), /Choose/);
});

async function withTools(request: Request, run: (client: Client) => Promise<void>, port?: number) {
  const server = new McpServer({ name: "art-test", version: "1" });
  registerArtTools(server, async () => ".", request, port);
  const [left, right] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "test", version: "1" });
  try {
    await server.connect(right);
    await client.connect(left);
    await run(client);
  } finally {
    await client.close();
    await server.close();
  }
}

test("MCP preview is offline, prepare delegates exactly once, including stale and clipping guards", async () => {
  const calls: string[] = [];
  await withTools(
    async (method, p) => {
      calls.push(method);
      if (method === "inspect") return { width: 8, height: 8, revision: 7 };
      assert.equal(method, "prepare_edit");
      assert.deepEqual(p.operation, patch({ ...drawing, prepare: target }).operation);
      return { status: "prepared", editToken: "test" };
    },
    async (client) => {
      assert.equal((await client.listTools()).tools.length, 4);
      const call = (args: object) =>
        client.callTool({ name: "libresprite_prepare_patch", arguments: { ...drawing, ...args } });
      const preview = await call({});
      assert.equal((preview.content as { type: string }[])[1]?.type, "image");
      assert.equal((await call({ rows: ["?"] })).isError, true);
      assert.equal(calls.length, 0);
      const prepared = await call({ prepare: target });
      assert.match(JSON.stringify(prepared.content), /prepared/);
      const stale = await call({ prepare: { ...target, expectedRevision: 6 } });
      assert.match(JSON.stringify(stale.content), /STALE_REVISION/);
      assert.equal(
        (await call({ prepare: { ...target, placements: [{ ...target.placements[0], x: 6 }] } })).isError,
        true,
      );
      assert.deepEqual(calls, ["inspect", "prepare_edit", "inspect", "inspect"]);
    },
  );
});

test("local model is opt-in, sends no art and maps a PNG to reusable rows without editor calls", async () => {
  const image = new PNG({ width: 2, height: 2 });
  put(image, 0, 0, 0xfeeeeeff);
  put(image, 1, 0, 0x010101ff);
  let sent: Record<string, unknown> = {};
  const http = httpServer(async (req, res) => {
    assert.equal(req.url, "/sdapi/v1/txt2img");
    let body = "";
    for await (const chunk of req) body += chunk;
    sent = JSON.parse(body);
    if (sent.prompt === "redirect") res.writeHead(302, { Location: "http://127.0.0.1:1/blocked" });
    res.end(JSON.stringify({ images: [sent.prompt === "bad-png" ? "broken" : previewPNG] }));
  });
  const previewPNG = preview(image);
  await new Promise<void>((done) => http.listen(0, "127.0.0.1", done));
  try {
    const address = http.address();
    assert.ok(address && typeof address === "object");
    await withTools(
      async () => assert.fail("unexpected bridge call"),
      async (client) => {
        const call = (prompt: string) =>
          client.callTool({
            name: "libresprite_generate_candidate",
            arguments: { width: 8, height: 8, prompt, palette: ["#ffffff", "#000000"] },
          });
        const result = await call("courier");
        assert.ok(!result.isError, JSON.stringify(result));
        const data = JSON.parse((result.content as { text: string }[])[0]!.text);
        assert.deepEqual(data.rows, Array(4).fill("AAAABBBB").concat(Array(4).fill("........")));
        assert.equal(data.applied, false);
        assert.equal(sent.prompt, "courier");
        assert.equal(sent.init_images, undefined);
        assert.equal(sent.save_images, false);
        assert.equal((await call("redirect")).isError, true);
        assert.equal((await call("bad-png")).isError, true);
      },
      address.port,
    );
  } finally {
    http.close();
  }
});
