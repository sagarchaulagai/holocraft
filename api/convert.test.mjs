import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { gzipSync } from "node:zlib";
import { once } from "node:events";
import HC from "../src/runtime.cjs";
import { createApi } from "./server.mjs";

// Build solid NBT fixtures without requiring private schematics in CI.
function structure(bedrock, size = [1, 1, 1]) {
  const volume = size.reduce((a, b) => a * b);
  const join = (...parts) => Buffer.concat(parts);
  const byte = (value) => Buffer.of(value);
  function int(value, size = 4) {
    const result = Buffer.alloc(size);
    if (bedrock) result.writeIntLE(value, 0, size);
    else result.writeIntBE(value, 0, size);
    return result;
  }
  const text = (s) => join(int(Buffer.byteLength(s), 2), Buffer.from(s));
  const tag = (type, name, data) => join(byte(type), text(name), data);
  const compound = (name, ...fields) => tag(10, name, join(...fields, byte(0)));
  const list = (name, type, ...items) =>
    tag(9, name, join(byte(type), int(items.length), ...items));
  const stone = join(tag(8, bedrock ? "name" : "Name", text("minecraft:stone")), byte(0));

  if (bedrock) {
    const layer = (id) => join(byte(3), int(volume), Buffer.alloc(volume * 4, id));
    return compound(
      "",
      tag(3, "format_version", int(1)),
      list("size", 3, ...size.map((n) => int(n))),
      compound(
        "structure",
        list("block_indices", 9, layer(0), layer(-1)),
        compound("palette", compound("default", list("block_palette", 10, stone)))
      )
    );
  }
  const vector = (name, values) =>
    compound(name, ...["x", "y", "z"].map((axis, i) => tag(3, axis, int(values[i]))));
  const words = Math.ceil(volume / 32);
  return gzipSync(
    compound(
      "",
      tag(3, "Version", int(7)),
      compound(
        "Regions",
        compound(
          "Stone",
          vector("Position", [0, 0, 0]),
          vector("Size", size),
          list("BlockStatePalette", 10, stone),
          tag(12, "BlockStates", join(int(words), Buffer.alloc(words * 8)))
        )
      )
    )
  );
}

const api = createApi();
let url;
before(async () => {
  api.listen(0, "127.0.0.1");
  await once(api, "listening");
  url = "http://127.0.0.1:" + api.address().port;
});
after(() => api.close());

function upload(...files) {
  const form = new FormData();
  for (const file of files) form.append("file", file);
  return fetch(url + "/api/convert", { method: "POST", body: form });
}

function raw(filename, body) {
  return fetch(url + "/api/convert?filename=" + encodeURIComponent(filename), {
    method: "POST",
    headers: { "Content-Type": "application/octet-stream" },
    body,
  });
}

async function checkPack(res, title, filename) {
  if (!res.ok) assert.fail(await res.text());
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("content-type"), "application/octet-stream");
  assert.ok(
    res.headers
      .get("content-disposition")
      .includes("filename*=UTF-8''" + encodeURIComponent(filename))
  );
  const bytes = new Uint8Array(await res.arrayBuffer());
  assert.equal(bytes.length, Number(res.headers.get("content-length")));
  const { files, read } = HC.openArchive(bytes, (name) => name);
  const manifest = JSON.parse(new TextDecoder().decode(await read("manifest.json")));
  assert.equal(manifest.header.name, title);
  assert.equal(manifest.modules[0].type, "resources");
  assert.ok(files.has("entity/cushion.entity.json"));
  assert.ok(files.has("ui/holocraft.json"));
  assert.ok([...files.keys()].some((key) => key.endsWith("_hp.geo.json")));
  const guide = await HC.readGuide(bytes);
  assert.equal(guide.scene.blocks.length, 1);
  assert.equal(guide.scene.blocks[0].type.name, "stone");
  return manifest.header.uuid;
}

test("multipart Litematica and Bedrock files produce separate, readable packs", async () => {
  const [one, two] = await Promise.all([
    upload(new File([structure(false)], "My house.litematic")),
    upload(new File([structure(true)], "Tower.MCSTRUCTURE")),
  ]);
  const a = await checkPack(one, "My house", "My-house.holocraft.mcpack");
  const b = await checkPack(two, "Tower", "Tower.holocraft.mcpack");
  assert.notEqual(a, b);
});

test("raw uploads preserve Unicode names without paths in download headers", async () => {
  const res = await raw("../café.mcstructure", structure(true));
  await checkPack(res, "café", "café.holocraft.mcpack");
  assert.doesNotMatch(res.headers.get("content-disposition"), /\.\.|[\\/]/);
});

test("both formats share the large-build threshold and project ceiling", async () => {
  for (const bedrock of [true, false]) {
    const name = bedrock ? "solid.mcstructure" : "solid.litematic";
    const scene = await HC.parse(name, structure(bedrock, [64, 16, 64]));
    assert.equal(scene.blocks.length, 65536);
    const guide = HC.configure(scene, 1);
    assert.equal(guide.mode, "slice");
    for (const [n, mode] of [
      [8192, "all"],
      [8193, "slice"],
    ]) {
      const part = { ...scene, blocks: scene.blocks.slice(0, n) };
      assert.equal(HC.configure(part, 1).mode, mode);
    }
    const project = { title: "Solid", host: "cushion", guides: [guide] };
    HC.validate(project);
    project.guides.push(HC.configure({ ...scene, blocks: scene.blocks.slice(0, 1) }, 2));
    assert.throws(() => HC.validate(project), /65,536/);
    await assert.rejects(HC.parse(name, structure(bedrock, [64, 17, 64])), /65,536/);
  }
});

test("large exports start on one layer and keep every batch of the same texture", async () => {
  const res = await raw("solid.litematic", structure(false, [32, 12, 32]));
  assert.equal(res.status, 200);
  const bytes = new Uint8Array(await res.arrayBuffer());
  const archive = HC.openArchive(bytes, (name) => name, 32 * 1024 ** 2);
  const pages = [...archive.files.keys()].filter((name) => /_hp(_\d+)?\.geo\.json$/.test(name));
  assert.ok(pages.length > 1);
  const json = async (name) => JSON.parse(new TextDecoder().decode(await archive.read(name)));
  const desc = (await json("entity/cushion.entity.json"))["minecraft:client_entity"].description;
  assert.match(desc.scripts.pre_animation.join(""), /_mode=1;.*_level=1;/);
  const guide = await HC.readGuide(bytes);
  assert.equal(guide.scene.blocks.length, 12288);
  const parts = guide.prebuilt.passes.flatMap(([, batches]) => batches);
  assert.equal(new Set(parts.map((p) => p.y)).size, 12);
  assert.equal(
    parts.reduce((n, p) => n + p.poly_mesh.polys.length, 0),
    12288 * 6
  );
  const linked = await HC.readGuide(bytes, 2, true);
  assert.equal(linked.prebuilt.passes.length, guide.prebuilt.passes.length);
  assert.equal(linked.mode, "slice");
  archive.files.delete(pages.at(-1));
  await assert.rejects(HC.readGuide(archive));
});

test("invalid uploads return JSON and leave the server usable", async () => {
  const bad = new File([Buffer.of(10)], "broken.mcstructure");
  for (const [status, request] of [
    [400, () => upload()],
    [400, () => upload(bad, bad)],
    [400, () => raw("empty.litematic", Buffer.alloc(0))],
    [400, () => raw("", structure(true))],
    [415, () => upload(new File([structure(true)], "other.zip"))],
    [415, () => fetch(url + "/api/convert", { method: "POST", body: "hello" })],
    [422, () => upload(bad)],
    [422, () => raw("broken.litematic", Buffer.of(31, 139, 0))],
    [413, () => raw("large.litematic", Buffer.alloc(16 * 1024 * 1024 + 1))],
    [405, () => fetch(url + "/api/convert")],
    [404, () => fetch(url + "/missing")],
  ]) {
    const res = await request();
    assert.equal(res.status, status);
    assert.ok((await res.json()).error);
  }
  assert.deepEqual(await (await fetch(url + "/health")).json(), { status: "ok" });
});
