// Build after bundle.mjs. File URLs cannot fetch sibling resources or
// construct a Worker from a file URL in Chromium. Make each Vite entry
// self-contained and keep all imported drawings in the browser.
import { readFileSync, writeFileSync, readdirSync, statSync, mkdirSync, existsSync, copyFileSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "dist");
const out = resolve(process.argv[2] || join(here, "../../dist/Primer Suite"));
const labs = readdirSync(root).filter((slug) => existsSync(join(root, slug, "index.html")));
if (!labs.length) throw new Error("Build the complete gallery first.");
const write = (file, contents) => {
  const path = join(out, file);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, contents);
};

// This function is serialized into the page. Only the embedded, same-folder
// assets are handled here. Ordinary requests use the browser's native fetch.
function installSamples(packed, worker) {
  const unpack = (data) =>
    new Blob([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))])
      .stream()
      .pipeThrough(new DecompressionStream("gzip"));
  const local = new URL(".", location.href).href;
  const fetchFile = window.fetch.bind(window);
  window.fetch = (resource, options) => {
    const url = new URL(resource instanceof Request ? resource.url : resource, location.href);
    if (url.href.startsWith(local)) {
      const key = decodeURIComponent(url.href.slice(local.length).split(/[?#]/)[0]);
      if (Object.hasOwn(packed, key))
        return Promise.resolve(
          new Response(unpack(packed[key]), {
            headers: { "Content-Type": key.endsWith(".wasm") ? "application/wasm" : "application/octet-stream" },
          }),
        );
    }
    return fetchFile(resource, options);
  };
  if (worker) {
    // Pass the compiled library its bytes directly in a blob worker.
    window.primerStepWorker = () => {
      const script =
        worker +
        "\nconst unpack=" +
        unpack.toString() +
        ";\nconst binary=" +
        JSON.stringify(packed["occt/occt-import-js.wasm"]) +
        ";\n" +
        "onmessage=async function(ev){try{const wasmBinary=await new Response(unpack(binary)).arrayBuffer();" +
        "const occt=await occtimportjs({wasmBinary});const {format,buffer,params}=ev.data;postMessage(occt.ReadFile(format,buffer,params))}catch{postMessage({success:false})}}";
      const uri = URL.createObjectURL(new Blob([script], { type: "text/javascript" }));
      try {
        return new Worker(uri);
      } finally {
        URL.revokeObjectURL(uri);
      }
    };
  }
}
const safeScript = (s) => s.replace(/<\/script/gi, "<\\/script");
for (const slug of ["", ...labs]) {
  const from = join(root, slug);
  const read = (name) => readFileSync(join(from, name));
  let html = read("index.html").toString();
  const files = {};
  for (const dir of ["samples", "occt"]) {
    if (!existsSync(join(from, dir))) continue;
    for (const f of readdirSync(join(from, dir), { recursive: true })) {
      if (!statSync(join(from, dir, f)).isFile()) continue;
      const path = dir + "/" + f.replaceAll("\\", "/");
      if (path === "samples/README.md") {
        write(join("Credits", slug + ".md"), read(path));
        continue;
      }
      if (/\.(js|txt)$/.test(path)) {
        write(join(slug, path), read(path));
        continue;
      }
      files[path] = gzipSync(read(path)).toString("base64");
    }
  }
  if (Object.keys(files).length) {
    const worker = slug === "device-lab" ? read("occt/occt-import-js.js").toString() : null;
    const script = "(" + installSamples.toString() + ")(" + JSON.stringify(files) + "," + JSON.stringify(worker) + ")";
    html = html.replace("</head>", () => "<script>" + safeScript(script) + "</script></head>");
  }
  html = html
    .replace(
      /<script type="module" crossorigin src="(.*?)"><\/script>/g,
      (_, s) => '<script type="module">' + safeScript(read(s).toString()) + "</script>",
    )
    .replace(
      /<link rel="stylesheet" crossorigin href="(.*?)">/g,
      (_, s) =>
        "<style>" +
        read(s)
          .toString()
          .replace(
            /url\((?:\.\/)?([^)]+\.woff2)\)/g,
            (_, f) => "url(data:font/woff2;base64," + read("assets/" + f).toString("base64") + ")",
          ) +
        "</style>",
    );
  if (
    /<(?:script [^>]*\bsrc=|link rel="(?:modulepreload|stylesheet)" [^>]*href=)/.test(
      html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, (tag) => tag.slice(0, tag.indexOf(">") + 1)),
    )
  )
    throw new Error("Unhandled external asset for " + slug);
  write(join(slug, "index.html"), html);
}
for (const item of readdirSync(join(root, "wiki"), { recursive: true })) {
  if (!/^(sdk[\\/]|.*\.(zip|tgz)$)/.test(item)) continue;
  const path = join("wiki", item);
  if (statSync(join(root, path)).isFile()) write(path, readFileSync(join(root, path)));
}
for (const face of ["dm-sans", "jetbrains-mono", "space-grotesk"])
  copyFileSync(
    join(here, "../../node_modules/@fontsource-variable", face, "LICENSE"),
    join(out, "Credits", face + ".txt"),
  );
const start = "./index.html#show/circuit-lab,pcb-design-lab,emi-emc-lab,dishwasher-lab,test-station/0/play";
write(
  "Start presentation.html",
  '<meta charset="utf-8"><title>Design review · Primers</title><meta http-equiv="refresh" content="0;url=' +
    start +
    '"><a href="' +
    start +
    '">Play design review</a>',
);
write(
  "Read me.txt",
  [
    "PRIMERS    /    INTERACTIVE DEMO LIBRARY",
    "",
    "Extract the entire ZIP before opening the files. Use a current desktop version of Chrome or Edge. Keep the folders together. No sign-in or server is required for the demos.",
    "",
    "Start presentation.html plays the design review automatically. Select Pause or interact with a demo to take control. The mint button runs the suggested experiment. Page Down and Page Up change stops. The lightbulb opens the talking point. The numbered menu lets you restart a stop or review session notes.",
    "",
    "At the end, choose Print / save PDF to keep a copy of the measurements. These notes stay in memory for the current presentation. A restart uses a fresh example.",
    "",
    "Open index.html to browse the complete gallery. Present offers four routes, a full walk-through and a custom tour. Add demos with + on the cards, then choose Edit my tour to reorder them.",
    "",
    "Choose Wiki in the gallery for searchable experiments and the Circuit Lab SDK. Extract the starter kit and serve it on localhost or HTTPS to integrate your own site.",
    "",
    "Open Circuit Lab examples/index.html to simulate a circuit or edit a routed board. Try Board shape, then Export CAD. To continue in Altium Designer, extract a CAD ZIP and open the .PrjPcb project. The ZIP also contains the KiCad board and a DXF outline.",
    "",
    "Guided examples use temporary sample data. Test Station uses simulated instruments in presentations and Sample run. The standalone tools can work with your own files. Use their project exports to keep your work when moving to a different computer.",
    "",
    "The circuits, EMI estimates, controller faults and performance curves are teaching models. Use verified measurements and design checks for engineering decisions.",
    "",
    "Sample credits and font licenses are under Credits. OpenCascade license files are included with Board Lab and Device Lab.",
    "",
  ].join("\r\n"),
);
console.log("Offline gallery built with", labs.length - 1, "demos and wiki in", out);
