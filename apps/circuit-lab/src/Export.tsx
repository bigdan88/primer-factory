import { useEffect, useState } from "react";
import { Icon } from "@primer/kit";
import type { Design } from "./model";
import { download } from "./Plot";
import { exportSchDoc } from "./altium";

type Notice = { error: string } | { filename: string; summary: string };
export function Export({ d }: { d: Design }) {
  const [notice, show] = useState<Notice>();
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
          d.parts.length
            ? "Download an editable .SchDoc with generic symbols and no footprints"
            : "Add a component before exporting"
        }
        aria-label="Export to Altium"
        onClick={save}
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
