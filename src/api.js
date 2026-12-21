// Browser API. Only scripts cross the network. The file stays in this browser.
const workerURL = new URL("./worker.js", import.meta.url);

function createWorker() {
  if (workerURL.origin === location.origin) return new Worker(workerURL);

  // Worker constructors require a same-origin script. Bootstrap the public
  // converter from a local blob when another website imports this module.
  const source =
    "self.holoCraftWorkerURL = " +
    JSON.stringify(workerURL.href) +
    "; importScripts(self.holoCraftWorkerURL);";
  const url = URL.createObjectURL(new Blob([source], { type: "text/javascript" }));
  try {
    return new Worker(url);
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Convert one browser File to a downloadable .holocraft.mcpack File. */
export async function convert(file) {
  if (!(file instanceof File) || !/\.(litematic|mcstructure)$/i.test(file.name)) {
    throw new TypeError("Choose a .litematic or .mcstructure file.");
  }

  const worker = createWorker();
  try {
    const { name, bytes } = await new Promise((resolve, reject) => {
      worker.onmessage = ({ data }) =>
        data.error ? reject(new Error(data.error)) : resolve(data.value);
      worker.onerror = () => reject(new Error("Could not load the HoloCraft converter."));
      worker.postMessage({ op: "convertFile", args: [file] });
    });
    return new File([bytes], name, { type: "application/octet-stream" });
  } finally {
    worker.terminate();
  }
}
