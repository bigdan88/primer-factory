import { labStorage } from "@primer/kit";
import { useState, useRef, type ChangeEvent } from "react";
import { type Design, devices, caption } from "./model";
import { encodeShare, readFile, saveFile } from "./projects";
import { decks, importSpice } from "./spice";
import { download } from "./Plot";

const prefix = "circuit-lab:project:";
function saved() {
  try {
    return Array.from({ length: labStorage.length }, (_, i) => labStorage.key(i) ?? "")
      .filter((k) => k.startsWith(prefix))
      .map((k) => k.slice(prefix.length))
      .sort();
  } catch {
    return [];
  }
}
export function Projects({ d, load, extra }: { extra?: React.ReactNode; d: Design; load: (d: Design) => void }) {
  const modal = useRef<HTMLDialogElement>(null);
  const [mode, show] = useState<"Projects" | "Import SPICE">("Projects"),
    [msg, tell] = useState(""),
    [names, list] = useState(saved),
    [name, rename] = useState(d.name);
  const [link, setLink] = useState(""),
    [raw, write] = useState<string>(decks["RC low-pass"]),
    [preview, setPreview] = useState<ReturnType<typeof importSpice>>();
  const close = () => modal.current?.close();
  function run(fn: () => void) {
    try {
      tell("");
      fn();
    } catch (e) {
      tell((e as Error).message);
    }
  }
  function update(text: string) {
    setPreview(undefined);
    write(text);
    tell("");
  }
  async function openFile(e: ChangeEvent<HTMLInputElement>, spice: boolean) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      if (file.size > 500000) throw Error("Use a file under 500 kB.");
      const data = await file.text();
      if (spice) {
        update(data);
        setPreview(importSpice(data));
      } else {
        load(readFile(data));
        close();
      }
    } catch (e) {
      tell((e as Error).message);
    }
  }
  const project = { ...d, name: name.trim() || d.name };
  const save = () =>
    run(() => {
      if (names.includes(project.name) && !confirm("Replace the saved copy of " + project.name + "?")) return;
      labStorage.setItem(prefix + project.name, saveFile(project));
      list(saved());
      tell("Saved on this device as " + project.name + ".");
    });
  const share = () =>
    run(() => {
      const url = location.href.split("#")[0] + encodeShare(project);
      setLink(url);
      if (location.protocol === "file:") {
        tell("This link opens on this machine. Send a project file to share offline.");
        return;
      }
      if (!navigator.clipboard) {
        tell("Select and copy the link below.");
        return;
      }
      navigator.clipboard.writeText(url).then(
        () => tell("Link copied. Anyone with this link can open a copy of your design."),
        () => tell("Select and copy the link below."),
      );
    });
  return (
    <div className="project-actions">
      {extra}
      {(["Import SPICE", "Projects"] as const).map((x) => (
        <button
          key={x}
          onClick={() => {
            show(x);
            rename(d.name);
            setLink("");
            tell("");
            list(saved());
            modal.current?.showModal();
          }}
        >
          <svg width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.7" viewBox="0 0 24 24">
            <path
              d={
                x === "Projects"
                  ? "M2 6Q2 4 4 4H9L12 7H20Q22 7 22 9V18Q22 20 20 20H4Q2 20 2 18ZM2 10H22"
                  : "M12 2V15M7 10L12 15L17 10M3 14V20H21V14"
              }
            />
          </svg>
          {x}
        </button>
      ))}
      <dialog className="project-dialog studio" ref={modal} aria-label={mode}>
        <div className="rack">
          <h2>{mode}</h2>
          <button aria-label="Close projects" onClick={close}>
            ×
          </button>
        </div>
        {mode === "Projects" ? (
          <>
            <label>
              Project name
              <input
                value={name}
                maxLength={96}
                onChange={(e) => {
                  rename(e.target.value);
                  setLink("");
                  tell("");
                }}
              />
            </label>
            <div className="row">
              <button className="run" onClick={save}>
                Save copy
              </button>
              <button
                onClick={() =>
                  run(() =>
                    download(
                      saveFile(project),
                      project.name.replace(/[^a-z0-9_-]/gi, "-") + ".circuit.json",
                      "application/json",
                    ),
                  )
                }
              >
                Download JSON
              </button>
              <button onClick={share}>Copy link</button>
              <label className="upload">
                Open JSON
                <input type="file" accept=".json" onChange={(e) => openFile(e, false)} />
              </label>
            </div>
            {link && <input readOnly aria-label="Share link" onFocus={(e) => e.target.select()} value={link} />}
            <p role="status">
              {msg || "Links include the circuit, models, probes, tolerances and faults. No account required."}
            </p>
            <h3>Saved on this device</h3>
            {!names.length && <p>Your active circuit autosaves. Save named copies here to revisit them.</p>}
            {names.map((k) => (
              <div className="rack record" key={k}>
                <b>{k}</b>
                <button
                  onClick={() =>
                    run(() => {
                      load(readFile(labStorage.getItem(prefix + k) ?? ""));
                      close();
                    })
                  }
                >
                  Open
                </button>
                <button
                  onClick={() =>
                    run(() => {
                      if (confirm("Delete the saved copy of " + k + "?")) {
                        labStorage.removeItem(prefix + k);
                        list(saved());
                      }
                    })
                  }
                >
                  Delete
                </button>
              </div>
            ))}
          </>
        ) : (
          <>
            <p>
              Paste a netlist or open a file. Supports R, L, C, D, Q, J, M with bulk tied to source, DC current, DC / AC
              / SIN / PULSE voltage, literal .param and .ac. Use 0 for ground and * for titles. M means milli, Meg means
              mega.
            </p>
            <div className="row">
              <label className="upload">
                Open netlist
                <input type="file" accept=".cir,.sp,.spi,.net,.txt,.spice" onChange={(e) => openFile(e, true)} />
              </label>
              {Object.entries(decks).map(([k, v]) => (
                <button key={k} onClick={() => update(v)}>
                  {k}
                </button>
              ))}
            </div>
            <textarea
              spellCheck={false}
              aria-label="SPICE netlist"
              rows={8}
              value={raw}
              onChange={(e) => update(e.target.value)}
            />
            {!preview && (
              <button className="run" onClick={() => run(() => setPreview(importSpice(raw)))}>
                Preview import
              </button>
            )}
            {msg && (
              <p role="alert" className="warn">
                {msg}
              </p>
            )}
            {preview && (
              <>
                <h3>
                  {preview.design.name} · {preview.design.parts.length} parts · {preview.nodes.size} nodes
                </h3>
                <p>{preview.design.parts.map((p) => p.id + " " + devices[p.k][0] + " " + caption(p)).join(" · ")}</p>
                {preview.warnings.map((w) => (
                  <p className="warn" key={w}>
                    {w}
                  </p>
                ))}
                <div className="row">
                  <button
                    className="run"
                    onClick={() => {
                      load(preview.design);
                      close();
                    }}
                  >
                    Load circuit
                  </button>
                  Undo restores the previous sheet.
                </div>
              </>
            )}
          </>
        )}
      </dialog>
    </div>
  );
}
