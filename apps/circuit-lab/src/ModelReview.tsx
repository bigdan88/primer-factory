import { useMemo, useState } from "react";
import { Icon } from "@primer/kit";
import { caption, devices, type Part, type Design } from "./model";
import { catalog, modelName, profileOf } from "./catalog";
import { toggle } from "./parameters";
import { modelReport, overview, referenceType } from "./modelReport";
import { Modal } from "./ModelModal";
import { PartArt } from "./Symbols";
import { download } from "./Plot";
import type { Result } from "./solver";

type Props = {
  d: Design;
  r: Result;
  edit: (p: Part) => void;
  update: (p: Part) => void;
  close: () => void;
  locate: (p: Part) => void;
};
export function ModelReview({ d, r, edit, update, close, locate }: Props) {
  const [filter, show] = useState("All");
  const [term, search] = useState("");
  const rows = useMemo(
    () =>
      d.parts
        .filter((p) => p.k !== "connector")
        .map((p) => ({
          p,
          name: devices[p.k][0],
          ref: profileOf(p),
          status: p.advanced?.enabled ? overview(p, r) : undefined,
        })),
    [d, r],
  );
  const detail = rows.filter((x) => x.status).length,
    notes = rows.filter((x) => x.status?.warn).length;
  const eligible = rows.filter(
    ({ p, ref, name, status }) =>
      (filter === "All" || (filter === "Detailed" ? status : filter === "Basic" ? !status : status?.warn)) &&
      [p.id, name, caption(p), ref?.id, ref?.maker, ...catalog[p.k].map((q) => q.id)]
        .join(" ")
        .toLowerCase()
        .includes(term.trim().toLowerCase()),
  );
  return (
    <Modal label="Circuit models" extra="mc-review" close={close}>
      <header className="mc-header">
        <div className="mc-list-icon">
          <Icon name="chip" size={26} />
        </div>
        <div>
          <span className="mc-kicker">Circuit Lab · {rows.length} components</span>
          <h2>Circuit models</h2>
        </div>
        <button className="mc-close" aria-label="Close circuit models" onClick={close}>
          <Icon name="close" />
        </button>
      </header>
      <div className="mc-filter">
        <div>
          {[
            ["All", rows.length],
            ["Detailed", detail],
            ["Basic", rows.length - detail],
            ["Review", notes],
          ].map(([key, n]) => (
            <button key={key} aria-pressed={filter === key} onClick={() => show(String(key))}>
              {key} <b>{n}</b>
            </button>
          ))}
        </div>
        <input
          type="search"
          aria-label="Search models"
          placeholder="Find a part or model…"
          value={term}
          onChange={(e) => search(e.target.value)}
        />
      </div>
      <div className="mc-list">
        {eligible.map(({ p, name, status, ref }) => (
          <div className="mc-item" key={p.id}>
            <button className="mc-locate" title="Select on the schematic" onClick={() => locate(p)}>
              <PartArt kind={p.k} />
              <span>
                <b>
                  {p.id} · {name}
                </b>
                <span>{caption(p)}</span>
              </span>
            </button>
            <label className="mc-toggle">
              <input
                type="checkbox"
                checked={!!status}
                aria-label={"Additional parameters for " + p.id}
                onChange={(e) => update(toggle(p, e.target.checked))}
              />
              <span>
                <b>{modelName(p)}</b>
                <span>
                  {status
                    ? ref
                      ? referenceType(p) + " · " + ref.maker
                      : "Custom parameters"
                    : p.advanced
                      ? "Settings retained"
                      : catalog[p.k].length + " profiles available"}
                </span>
              </span>
            </label>
            <div className="mc-status" data-warn={!!status?.warn} title={status?.detail}>
              {status?.warn ? status.detail : (status?.status ?? "—")}
            </div>
            <button
              disabled={!status}
              aria-label={"Edit model for " + p.id}
              title={status ? "Tune and compare" : "Check the box to enable additional parameters first"}
              onClick={() => edit(p)}
            >
              Tune <Icon name="chevron" size={15} />
            </button>
          </div>
        ))}
        {!eligible.length && (
          <div className="mc-empty">
            {!rows.length ? "Add a component on the schematic to start." : "No components match this filter."}
          </div>
        )}
      </div>
      <footer className="mc-footer">
        <div>
          <strong>Additional parameters</strong>
          <span>Check a part to enable its model. Turning it off keeps its main value and saves your settings.</span>
        </div>
        <button
          disabled={!rows.length}
          onClick={() => download(modelReport(d, r), "circuit-models.csv", "text/csv;charset=utf-8")}
        >
          Export CSV ↓
        </button>
        <button className="mc-primary" onClick={close}>
          Done
        </button>
      </footer>
    </Modal>
  );
}
