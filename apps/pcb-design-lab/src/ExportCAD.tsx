import { useState, useRef, useEffect } from "react";
import { kicadPCB } from "./kicad";
import { fileStem, exportNames } from "./cadBoard";
import { outlineDXF } from "./dxf";
import { boardThickness } from "./outline";
import { download } from "./files";
import { boardSchematic, cadPack } from "./cadPack";
import { pcbDoc } from "./pcbDoc";
import { Artwork, BoardGrid, Dimensions } from "./BoardArt";
import type { Board, Geo, Report } from "./board";
import type { Design } from "../../circuit-lab/src/model";

export function DownloadIcon() {
  return (
    <svg
      viewBox="0 0 20 20"
      width="17"
      height="17"
      stroke="currentColor"
      fill="none"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M10 2v11m-4-4 4 4 4-4M3 12v5h14v-5" />
    </svg>
  );
}
export function ExportCAD({
  b,
  g,
  report,
  close,
  pending,
}: {
  b: Board;
  g: Geo;
  report: Report;
  close: () => void;
  pending?: { d: Design; update: () => void };
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  const stem = fileStem(b);
  const [message, notify] = useState(""),
    [error, alert] = useState("");
  const u = Math.max(b.width / 260, b.height / 200);
  const labels = exportNames(g.names);
  const rows = [
    ["ad", "Altium PCB", ".PcbDoc", "Editable layout, parts and copper"],
    ["sch", "Altium schematic", ".SchDoc", "Symbols with matching component IDs"],
    ["pcb", "KiCad PCB", ".kicad_pcb", "Self-contained board with footprints"],
    ["dxf", "Mechanical outline", ".dxf", "Closed profiles and mounting holes in mm"],
  ];
  function save(which: string) {
    try {
      alert("");
      notify("");
      const deliver = (data: string | Uint8Array, name: string, type: string) => {
        download(data, name, type);
        notify(name + " · Download started");
      };
      if (which === "pcb") deliver(kicadPCB(b), stem + ".kicad_pcb", "application/octet-stream");
      else if (which === "ad") deliver(pcbDoc(b), stem + ".PcbDoc", "application/octet-stream");
      else if (which === "sch") {
        const source = pending ? { design: pending.d } : b;
        deliver(boardSchematic(source), fileStem(source) + ".SchDoc", "application/octet-stream");
      } else if (which === "dxf") deliver(outlineDXF(b), stem + ".dxf", "image/vnd.dxf");
      else {
        const pack = cadPack(b);
        deliver(pack.bytes, pack.name, "application/zip");
        if (pack.warning) alert(pack.warning);
      }
    } catch (e) {
      alert((e as Error).message);
    }
  }
  return (
    <dialog className="cad-dialog" ref={ref} aria-label="Export CAD" onCancel={close}>
      <header className="mech-head">
        <div>
          <small>PCB DESIGN LAB　 /　 {b.design.name}</small>
          <h2>Export CAD</h2>
        </div>
        <button onClick={close} aria-label="Close CAD export">
          ×
        </button>
      </header>
      <div className="mech-scroll">
        {pending && (
          <div className="cad-note">
            <strong>Schematic changes are pending</strong>
            <p>
              The PCB preview and board files show the last applied version. Download .SchDoc for the current
              schematic, or review changes before exporting both together.
            </p>
            <button onClick={pending.update}>Review PCB changes →</button>
          </div>
        )}
        <div className="cad-grid">
          <div className="cad-art">
            <svg
              viewBox={[-40 * u, -40 * u, b.width + 60 * u, b.height + 55 * u].join(" ")}
              role="img"
              aria-label="Board to export"
            >
              <BoardGrid {...b} />
              <Dimensions width={b.width} height={b.height} unit={u} />
              <Artwork panel={b} b={b} g={g} />
            </svg>
            <div>
              {b.width} × {b.height} × {boardThickness(b)} mm · {b.layers ?? 2} layers · {g.sites.length} parts
              · {g.nets.length} nets · {report.viaCount} {report.viaCount === 1 ? "via" : "vias"}
            </div>
          </div>
          <div className="cad-actions">
            {rows.map(([id, name, extension, desc]) => (
              <button key={id} aria-label={"Download " + extension} onClick={() => save(id)}>
                <span>
                  <strong>{name}</strong>
                  <small>{desc}</small>
                </span>
                <code>{extension}</code>
                <DownloadIcon />
              </button>
            ))}
          </div>
        </div>
        <section className="cad-note">
          <strong>Continue in Altium Designer</strong>
          <p>
            Open <b>.PcbDoc</b> to edit the board. For the schematic and layout together, extract the ZIP and
            open <b>.PrjPcb</b>. Check component links before updating the PCB.
          </p>
        </section>
        <div className="cad-check" data-ok={report.missing.length + report.issues.length === 0}>
          <b>
            {report.missing.length + report.issues.length === 0
              ? "✓ Connected · Lab checks passed"
              : report.missing.length + " open links · " + report.issues.length + " issues · Draft layout"}
          </b>
          <p>
            Teaching footprints and simplified 3D bodies. Verify land patterns, pinouts and design rules in CAD
            before fabrication.
          </p>
          {b.legacy && <p>This practice board uses generic footprints and sequential pad numbers.</p>}
          {labels.some((v, i) => g.names[i] !== v) && (
            <p>Repeated net names gain a suffix to keep isolated connections separate.</p>
          )}
        </div>
      </div>
      <footer className="mech-foot">
        <div>
          {error ? (
            <p role="alert">{error}</p>
          ) : message ? (
            <p role="status">{message}</p>
          ) : pending ? (
            <p>Update the PCB to bundle a matching schematic and layout.</p>
          ) : (
            <p>
              The ZIP includes all four files, parts and pin lists,
              <br /> and an editable lab project.
            </p>
          )}
        </div>
        <button className="cta" onClick={() => save("zip")} disabled={!!pending}>
          <DownloadIcon />
          Download CAD ZIP
        </button>
      </footer>
    </dialog>
  );
}
