import { createServer } from "node:http";
import { Worker } from "node:worker_threads";

const MAX_FILE = 16 * 1024 * 1024;
const MAX_FORM = MAX_FILE + 64 * 1024;
const MAX_CONCURRENT = 2;
const CONVERSION_TIMEOUT = 30_000;

function fail(res, status, error) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify({ error }));
}

async function readBody(req, limit) {
  if (Number(req.headers["content-length"]) > limit) return null;
  let size = 0;
  const chunks = [];
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > limit) return null;
    chunks.push(chunk);
  }
  // Use a dedicated transferable allocation rather than a pooled Buffer.
  const body = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.length;
  }
  return body;
}

async function runConversion(upload, res) {
  const worker = new Worker(new URL("./convert.mjs", import.meta.url), {
    workerData: upload,
    transferList: [upload.body.buffer],
    resourceLimits: { maxOldGenerationSizeMb: 256 },
  });
  const cancel = () => worker.terminate();
  res.once("close", cancel);
  let timer;
  try {
    return await new Promise((resolve, reject) => {
      timer = setTimeout(
        () => resolve({ status: 504, error: "Conversion timed out." }),
        CONVERSION_TIMEOUT
      );
      worker.once("message", resolve);
      worker.once("error", reject);
      worker.once("exit", () => reject(new Error("Converter stopped before returning a pack.")));
    });
  } finally {
    clearTimeout(timer);
    res.off("close", cancel);
    await worker.terminate();
  }
}

function sendPack(res, { name, bytes }) {
  const ascii = name.replace(/[^a-zA-Z0-9_.-]/g, "_");
  res.writeHead(200, {
    "Content-Type": "application/octet-stream",
    "Content-Length": bytes.length,
    "Content-Disposition": `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(name)}`,
  });
  res.end(bytes);
}

export function createApi() {
  let active = 0;
  return createServer({ requestTimeout: 30_000, headersTimeout: 10_000 }, async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    const url = URL.parse(req.url, "http://localhost");
    if (url?.pathname === "/health" && req.method === "GET") {
      res.writeHead(200, { "Content-Type": "application/json" });
      return res.end('{"status":"ok"}');
    }
    if (url?.pathname !== "/api/convert") return fail(res, 404, "Unknown endpoint.");
    if (req.method !== "POST") {
      res.setHeader("Allow", "POST");
      return fail(res, 405, "Use POST to convert a structure.");
    }

    const contentType = req.headers["content-type"] ?? "";
    const mediaType = contentType.split(";")[0].trim().toLowerCase();
    const raw = mediaType === "application/octet-stream";
    if (!raw && mediaType !== "multipart/form-data") {
      return fail(res, 415, "Use multipart/form-data or application/octet-stream.");
    }
    const filename = raw ? url.searchParams.get("filename") : null;
    if (raw && !filename) return fail(res, 400, "Supply a filename query parameter.");
    if (active >= MAX_CONCURRENT) {
      res.setHeader("Retry-After", "2");
      return fail(res, 503, "Converter busy. Try again shortly.");
    }

    active++;
    try {
      const body = await readBody(req, raw ? MAX_FILE : MAX_FORM);
      if (!body) {
        // Discard any bytes still arriving so clients receive the 413 response.
        req.resume();
        return fail(res, 413, "Upload exceeds the 16 MiB file limit.");
      }
      if (!body.length) return fail(res, 400, "The request body is empty.");
      if (res.destroyed) return;
      const result = await runConversion({ body, filename, contentType }, res);
      if (res.destroyed) return;
      if (result.error) return fail(res, result.status, result.error);
      sendPack(res, result);
    } catch {
      if (!res.destroyed) fail(res, 500, "The converter could not complete this request.");
    } finally {
      active--;
    }
  });
}

if (import.meta.main) {
  const port = Number(process.env.PORT ?? 3000);
  const host = process.env.HOST ?? "127.0.0.1";
  const server = createApi();
  server.listen(port, host, () => {
    console.log("HoloCraft API listening on http://" + host + ":" + server.address().port);
  });
}
