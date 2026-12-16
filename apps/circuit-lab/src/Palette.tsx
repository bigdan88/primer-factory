import { type CSSProperties, useState, useRef, type PointerEvent } from "react";
import { blocks, devices, isAmp, isBjt, isFet, isJfet, type Kind, type Block, type Point } from "./model";
import { families as connectors, presets, type Connector, type Family } from "./connectors";
import { PartArt } from "./Symbols";

const families: Record<string, Kind[]> = {
  Sources: ["ac", "dc", "current", "pulse"],
  Connectors: ["connector"],
  Passives: ["r", "c", "l", "lamp"],
  Rectifiers: ["bridge"],
  "Op-amps & ICs": ["opamp", "comparator"],
  "Bipolar transistors": ["npn", "pnp", "dnpn", "dpnp"],
  "Field-effect transistors": ["nmos", "pmos", "njfet", "pjfet", "ndmos", "pdmos"],
  Diodes: ["diode", "signal", "schottky", "zener", "tvs", "photo", "led"],
  Switches: ["sw", "pwm", "triac"],
};
const half = blocks.find((b) => b.name === "Half-wave rectifier")!;
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
function connectorKinds(q: string) {
  return (Object.keys(connectors) as Family[]).filter((t) =>
    norm(
      "Connectors " +
        connectors[t].name +
        " " +
        connectors[t].detail +
        " " +
        {
          header: "male headers dupont",
          socket: "female headers dupont",
          wire: "jst",
          boxed: "idc",
          terminal: "block",
        }[t] +
        " breakout",
    ).includes(q),
  );
}
function matches(k: Kind, q: string) {
  if (k === "connector") return connectorKinds(q).length > 0;
  const alias = isBjt(k)
    ? "bjt bipolar transistor"
    : isFet(k)
      ? (isJfet(k) ? "jfet transistor" : "mosfet transistor") +
        (k.startsWith("p") ? " p channel pfet" : " n channel nfet")
      : isAmp(k)
        ? k === "opamp"
          ? "operational amplifier ic"
          : "comparator ic"
        : k === "tvs"
          ? "tvs diode"
          : k === "diode"
            ? "pn rectifier diode"
            : k === "led"
              ? "light emitting diode"
              : "";
  return norm(devices[k][0] + " " + k + " " + alias).includes(q);
}
export function Palette({
  start,
  place,
  drop,
}: {
  start: (e: PointerEvent, k: Kind, connector?: Connector) => void;
  place: (k: Kind, connector?: Connector) => void;
  drop: (b: Block, at?: Point) => void;
}) {
  const [family, select] = useState("");
  const [query, search] = useState("");
  const grid = useRef<HTMLDivElement>(null);
  const drag = useRef<Point>();
  const q = norm(query).replace(/^(bjt|fet|mosfet|jfet|opamp|diode|transistor|rectifier)s$/, "$1");
  const groups = Object.entries(families).flatMap(([name, all]) => {
    if (family && name !== family) return [];
    const kinds = all.filter((k) => matches(k, q) || (q !== "opamp" && norm(name).includes(q)));
    const showHalf = name === "Rectifiers" && (norm(half.name + " diode block").includes(q) || norm(name).includes(q));
    return kinds.length || showHalf ? [{ name, kinds, showHalf }] : [];
  });
  function reset() {
    grid.current?.scrollTo(0, 0);
  }
  return (
    <>
      <div className="part-search">
        <input
          type="search"
          placeholder="Find a part…"
          aria-label="Find a part"
          value={query}
          onChange={(e) => {
            search(e.target.value);
            select("");
            reset();
          }}
        />
        <select
          aria-label="Part family"
          value={family}
          onChange={(e) => {
            select(e.target.value);
            search("");
            reset();
          }}
        >
          <option value="">All {Object.keys(devices).length - 1 + Object.keys(connectors).length} parts</option>
          {Object.keys(families).map((f) => (
            <option key={f}>{f}</option>
          ))}
        </select>
      </div>
      <div className="bins" ref={grid}>
        {groups.map(({ name, kinds, showHalf }) => (
          <section
            key={name}
            style={{ "--items": name === "Connectors" ? 5 : kinds.length + Number(showHalf) } as CSSProperties}
            aria-label={name}
          >
            <h3>{name}</h3>
            {showHalf && (
              <button
                title="Insert half-wave rectifier · single diode and load"
                aria-label="Half-wave rectifier"
                onPointerDown={(e) => {
                  if (e.button !== 0) return;
                  drag.current = { x: e.clientX, y: e.clientY };
                  e.currentTarget.setPointerCapture(e.pointerId);
                }}
                onPointerUp={(e) => {
                  const o = drag.current;
                  drag.current = undefined;
                  if (o)
                    drop(
                      half,
                      Math.hypot(e.clientX - o.x, e.clientY - o.y) > 6 ? { x: e.clientX, y: e.clientY } : undefined,
                    );
                }}
                onPointerCancel={() => (drag.current = undefined)}
                onClick={(e) => {
                  if (!e.detail) drop(half);
                }}
              >
                <PartArt kind="diode" />
                <span>Half-wave rectifier</span>
                <small>Diode + load</small>
              </button>
            )}
            {name === "Connectors" &&
              connectorKinds(q).map((t) => (
                <button
                  key={t}
                  title={"Add " + connectors[t].name}
                  onPointerDown={(e) => start(e, "connector", presets[t])}
                  onClick={(e) => {
                    if (!e.detail) place("connector", presets[t]);
                  }}
                >
                  <PartArt kind="connector" family={t} />
                  <span>{connectors[t].name}</span>
                </button>
              ))}
            {kinds
              .filter((k) => k !== "connector")
              .map((k) => (
                <button
                  key={k}
                  title={"Add " + devices[k][0]}
                  onPointerDown={(e) => start(e, k)}
                  onClick={(e) => {
                    if (!e.detail) place(k);
                  }}
                >
                  <PartArt kind={k} />
                  <span>{devices[k][0]}</span>
                </button>
              ))}
          </section>
        ))}
        {!groups.length && (
          <button className="emptyParts" onClick={() => search("")}>
            No match · Clear search
          </button>
        )}
      </div>
    </>
  );
}
