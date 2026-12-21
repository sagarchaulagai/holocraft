// A fresh worker isolates each upload from the server and from other builds.
import { parentPort, workerData } from "node:worker_threads";
import HC from "../src/runtime.cjs";

const { body, contentType, filename } = workerData;

async function readUpload() {
  if (filename !== null) return new File([body], filename);

  const response = new Response(body, { headers: { "Content-Type": contentType } });
  const fields = await response.formData();
  const file = fields.get("file");
  if ([...fields.keys()].length !== 1 || !(file instanceof File)) {
    throw new Error("Expected exactly one file.");
  }
  return file;
}

async function run() {
  const fail = (status, error) => parentPort.postMessage({ status, error });
  let file;
  try {
    file = await readUpload();
  } catch {
    return fail(400, 'Send exactly one file in the multipart field "file".');
  }
  if (!file.size) return fail(400, "The uploaded file is empty.");
  if (file.size > HC.MAX_FILE_BYTES) return fail(413, "File exceeds 16 MiB.");
  if (!/\.(litematic|mcstructure)$/i.test(file.name)) {
    return fail(415, "Choose a .litematic or .mcstructure file.");
  }

  try {
    const result = await HC.convertFile(file);
    parentPort.postMessage(result, [result.bytes.buffer]);
  } catch (error) {
    // Don't expose stack traces, internal paths or arbitrary parser diagnostics.
    const reason =
      error.name === "ConversionError"
        ? error.message
        : "Cannot convert this structure. Check its format, compression and block data.";
    fail(422, reason);
  }
}

await run();
