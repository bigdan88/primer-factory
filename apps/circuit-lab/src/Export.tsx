import { useEffect, useState } from "react";
import { Icon } from "@primer/kit";
import type { Design } from "./model";
import { download } from "./Plot";
import { exportSchDoc } from "./altium";
import { createPortal } from "react-dom";
import { check, geometry, type Board } from "../../pcb-design-lab/src/board";
import { ExportCAD } from "../../pcb-design-lab/src/ExportCAD";

type Notice = { error: string } | { filename: string; summary: string };
export function Export({
  d,
  board,
  pending,
  start,
}: {
  d: Design;
  board?: Board;
  pending: boolean;
  start: () => void;
}) {
  const [notice, show] = useState<Notice>();
  const [cad, open] = useState(false);
  const linkedBoard = board && cad ? (pending ? board : { ...board, design: d }) : undefined;
  const geo = linkedBoard && geometry(linkedBoard);
  useEffect(() => {
    if (!notice || "error" in notice) return;
    const timeout = setTimeout(() => show(undefined), 7500);
    return () => clearTimeout(timeout);
  }, [notice]);
  function save() {
    try {
      const out = exportSchDoc(d);
      download(out.bytes, out.filename, "application/octet-stream");
      const summary = [
        d.parts.length + (d.parts.length === 1 ? " part" : " parts"),
        out.nets + (out.nets === 1 ? " net" : " nets"),
        out.open ? out.open + (out.open === 1 ? " open pin" : " open pins") : "",
        out.labels ? out.labels + " net labels" : "",
      ]
        .filter(Boolean)
        .join(" · ");
      show({ filename: out.filename, summary });
    } catch (e) {
      show({ error: e instanceof Error ? e.message : "Could not create the schematic." });
    }
  }
  return (
    <>
      <button
        className="altium"
        title={
          board
            ? "Export a schematic, editable PCB, DXF or complete CAD ZIP"
            : d.parts.length
              ? "Download an editable .SchDoc with generic symbols and no footprints"
              : "Add a component before exporting"
        }
        aria-label="Export to Altium"
        onClick={board ? () => open(true) : save}
        disabled={!d.parts.length}
      >
        <svg
          viewBox="0 0 20 20"
          fill="none"
          strokeWidth="1.8"
          stroke="currentColor"
          width="17"
          height="17"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M10 2v11m-4-4 4 4 4-4M3 12v5h14v-5" />
        </svg>
        <span>
          <span>Export to </span>Altium
        </span>
      </button>
      {linkedBoard &&
        geo &&
        createPortal(
          <div className="pcb cad-overlay">
            <ExportCAD
              b={linkedBoard}
              g={geo}
              report={check(linkedBoard, geo)}
              close={() => open(false)}
              pending={
                pending
                  ? {
                      d,
                      update: () => {
                        open(false);
                        start();
                      },
                    }
                  : undefined
              }
            />
          </div>,
          document.body,
        )}
      {notice && (
        <aside className="export-notice" role="status">
          <button onClick={() => show(undefined)} aria-label="Dismiss export message">
            <Icon name="close" size={16} />
          </button>
          {"error" in notice ? (
            <>
              <strong>Check your schematic</strong>
              <section>{notice.error}</section>
            </>
          ) : (
            <>
              <strong>{notice.filename}</strong>
              <div>{notice.summary}</div>
              <section>
                The schematic includes pad references for selected models. Assign and verify actual footprints
                in Altium Designer.
              </section>
            </>
          )}
        </aside>
      )}
    </>
  );
}
