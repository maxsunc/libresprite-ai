// GPL-2.0-only. Only for the disposable editor owned by the invoking test.
import assert from "node:assert/strict";

export async function testSpriteWorkflow(call) {
  const walk = await call("review_motion", { template: "walk" });
  assert.equal(walk.plants[0].maxDrift, 0);
  const { documentId } = await call("create", { width: 16, height: 16, name: "Sprite workflow regression" });
  const current = () => call("inspect", { documentId });
  const target = async () => ({ documentId, expectedRevision: (await current()).revision });
  await call("add_frame", { ...await target(), index: 1 });
  const layerId = (await current()).layers[0].layerId;
  const placements = [{ layerId, frame: 0, x: 4, y: 4 }, { layerId, frame: 1, x: 5, y: 2 }];
  const shape = { colors: { A: "#ff8030", B: "#202034" }, rows: [".AA.", "ABBA", "AAAA"] };
  const prepare = async (args, placements) => {
    const token = await call("prepare_patch", { ...args, prepare: { ...await target(), placements } });
    assert.equal(token.status, "prepared");
    const result = await call("apply_edit", { documentId, editToken: token.editToken });
    assert.equal(result.status, "applied");
  };
  const compare = () => call("review_sprite", { documentId, layerId, fromFrame: 0, toFrame: 1,
    region: { x: 4, y: 4, width: 4, height: 3 }, scale: 12 });
  await prepare(shape, placements);
  const clean = await compare();
  assert.deepEqual(clean.offset, { dx: 1, dy: -2 });
  assert.equal(clean.displayedChanges, 0);
  await prepare({ rows: ["B."], colors: shape.colors }, [{ layerId, frame: 1, x: 6, y: 2 }]);
  assert.deepEqual((await compare()).changedAt, [{ x: 6, y: 2 }]);
  await call("undo", await target());
  assert.equal((await compare()).displayedChanges, 0);
  await call("save", { ...await target(), path: "art-guide.ase" });
  await call("close_document", { ...await target(), confirm: true });
  const capture = { path: "art-guide.ase", frame: 0, anchors: [{name:"tip",x:5,y:4}] };
  await call("character_reference", { name: "guide", capture });
  assert.equal((await call("character_reference", { name: "guide" })).stale, false);
  console.log("PASS: pose template, guarded patches, translated feature, single-pixel change, undo and saved reference.");
}
