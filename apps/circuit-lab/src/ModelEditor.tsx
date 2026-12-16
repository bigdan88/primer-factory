import { Modal } from "./ModelModal";
import { SavedModels } from "./PresetLibrary";
import { useDeferredValue, useId, useMemo, useRef, useState } from "react";
import { Icon } from "@primer/kit";
import { caption, devices, type Kind, type Design, type Part } from "./model";
import { catalog, choose, modelName, modified, profileOf, type Profile } from "./catalog";
import { description, resolve, toggle, ratings, keys, bounds, binary, type Field } from "./parameters";
import { simulate, type Result } from "./solver";
import { assess, exceeded, type Assessment } from "./ratings";
import { limits } from "./projects";
import { editValue, replacePart, reading, modelTips, overview, precision } from "./modelReport";
import { ModelScope } from "./ModelScope";
import { PartArt } from "./Symbols";
import { extent, fitted } from "./footprints";

// Use the same physical lands as the PCB editor. The pin numbers here
// deliberately describe the package, rather than the simulator's pin order.
function LandPreview({ part }: { part: Part }) {
  const { pattern: f, mount, status } = fitted(part);
  const { w, h } = extent(f);
  return (
    <div className="mc-lands">
      <svg
        viewBox={[-w - 0.6, -h - 0.6, 2 * w + 1.2, 2 * h + 1.2].join(" ")}
        aria-label={f.code + " top view"}
        role="img"
      >
        <rect
          x={-f.width / 2}
          y={-f.depth / 2}
          width={f.width}
          height={f.depth}
          rx=".23"
          fill="#326765"
          stroke="#a6d0c5"
          strokeWidth=".09"
        />
        {f.lands.map((l) => (
          <g key={l.number} transform={"translate(" + l.x + " " + l.y + ")"}>
            <title>
              Pad {l.number} · {l.function}
            </title>
            {l.drill ? (
              <>
                <circle r={l.w / 2} fill={l.terminal === undefined ? "#7c9094" : "#ffda8a"} />
                <circle r={l.drill / 2} fill="#112b37" />
              </>
            ) : (
              <rect
                x={-l.w / 2}
                y={-l.h / 2}
                width={l.w}
                height={l.h}
                rx=".07"
                fill={l.terminal === undefined ? "#7c9094" : "#ffda8a"}
              />
            )}
          </g>
        ))}
        <circle cx={f.lands[0].x} cy={f.lands[0].y - f.lands[0].h / 2 - 0.29} r=".15" fill="#fff" />
      </svg>
      <div>
        <strong>PCB · {f.code}</strong>
        <span>
          {mount} · {f.width} × {f.depth} × {f.height} mm body
        </span>
        <span>
          {f.lands
            .map(
              (l) =>
                l.number +
                (l.number === l.function ? "" : " " + l.function) +
                (l.terminal === undefined ? " (unused)" : ""),
            )
            .join("　")}
        </span>
        {status === "Edited" && <small>Edited · Check the part number before ordering.</small>}
      </div>
    </div>
  );
}

type Update = (part: Part) => void;
type InputProps = {
  value: number;
  unit: string;
  label: string;
  hint: string;
  range: [number, number];
  set: (n: number) => void;
  inline?: boolean;
};
function NumberBox({ value, unit, label, hint, range: [min, max], set, inline }: InputProps) {
  const [raw, write] = useState<string>();
  const bad = raw !== undefined && (raw === "" || !Number.isFinite(+raw) || +raw < min || +raw > max);
  return (
    <span className="mc-number" data-invalid={bad || undefined}>
      <input
        type="number"
        step="any"
        min={min}
        max={max}
        required
        aria-label={label}
        aria-description={hint}
        aria-invalid={bad}
        title={hint + " (" + min + " to " + max + " " + unit + ")"}
        value={raw ?? value}
        onChange={(e) => {
          write(e.currentTarget.value);
          const n = e.currentTarget.valueAsNumber;
          if (n >= min && n <= max) set(n);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" && inline) e.currentTarget.blur();
        }}
        onBlur={() => {
          if (!bad || inline) write(undefined);
        }}
      />
      {unit && <span>{unit}</span>}
      {bad && (
        <em>
          {min} to {max}
        </em>
      )}
    </span>
  );
}
function FieldRow({
  p,
  field,
  update,
  inline = false,
  point,
}: {
  p: Part;
  field: Field;
  update: Update;
  inline?: boolean;
  point?: (key: Field) => void;
}) {
  const { label, unit, help } = description(p.k, field);
  const value = resolve(p)![field];
  const ref = profileOf(p);
  const initial = resolve(choose(p, ref))![field];
  const edited = value !== initial;
  const tag = edited
    ? "Edited"
    : ref?.stated.includes(field)
      ? "Sheet"
      : ref?.values[field] !== undefined ||
          ["vtc", "tcr"].includes(field) ||
          (field === "shunt" && p.k.includes("mos"))
        ? "Fit"
        : "";
  function set(n: number) {
    update(editValue(p, field, n));
  }
  return (
    <div
      className={"mc-field" + (inline ? " mc-quick" : "")}
      title={help}
      onFocus={() => {
        if (!binary(field)) point?.(field);
      }}
    >
      <div>
        <span>{label}</span>
        {!inline &&
          (edited ? (
            <button
              type="button"
              className="mc-reset"
              aria-label={"Reset " + label}
              title={"Reset to " + initial + " " + unit}
              onClick={() => set(initial)}
            >
              <Icon name="loop" size={12} />
              {tag}
            </button>
          ) : (
            tag && <small data-source={tag}>{tag}</small>
          ))}
      </div>
      {binary(field) ? (
        <label className="mc-boolean">
          <input
            type="checkbox"
            checked={!!value}
            aria-label={label}
            aria-description={help}
            onChange={(e) => set(Number(e.target.checked))}
          />
          {value ? "Enabled" : "Disabled"}
        </label>
      ) : (
        <NumberBox
          value={value}
          label={label}
          unit={unit}
          range={bounds(p.k, field)}
          hint={help}
          set={set}
          inline={inline}
        />
      )}
      {!inline && <p>{help}</p>}
    </div>
  );
}
const quick: Partial<Record<Kind, Field[]>> = {
  r: ["temp", "tcr"],
  c: ["series", "shunt"],
  l: ["series", "sat"],
  ac: ["series", "phase"],
  dc: ["series", "ramp"],
  lamp: ["cold", "tau"],
  opamp: ["gbw", "slew"],
  comparator: ["hyst", "delayNs"],
  triac: ["hold", "trigger"],
  pulse: ["duty", "series"],
  current: ["shunt", "temp"],
};
function suggestions(p: Part) {
  const choices = catalog[p.k];
  if (!["c", "l", "r"].includes(p.k)) return choices;
  return [...choices].sort((a, b) => Math.abs(Math.log(a.value! / p.v)) - Math.abs(Math.log(b.value! / p.v)));
}
function quickFields(p: Part) {
  if (["nmos", "pmos", "ndmos", "pdmos"].includes(p.k)) return ["series", "drive"] as Field[];
  return (
    quick[p.k] ??
    keys(p.k)
      .filter((k) => !binary(k) && !ratings.includes(k) && !["temp", "tcr", "vtc"].includes(k))
      .slice(0, 2)
  );
}
export function ModelSwitch({ p, r, update, edit }: { p: Part; r: Result; update: Update; edit: () => void }) {
  const on = !!p.advanced?.enabled,
    ref = profileOf(p),
    choices = suggestions(p);
  const id = useId();
  const status = on ? overview(p, r) : null;
  const fields = quickFields(p);
  return (
    <div className={"mc-switch" + (on ? " mc-on" : "")}>
      <label
        className="mc-toggle"
        title={
          on
            ? "Turn off extra effects while keeping the main value and your settings."
            : "Add non-ideal behavior to " + p.id + " only, with editable part profiles."
        }
      >
        <input
          type="checkbox"
          aria-label="Additional parameters"
          aria-controls={id}
          checked={on}
          onChange={(e) => update(toggle(p, e.target.checked))}
        />
        <span>Additional parameters</span>
        {!on && (
          <b>
            {choices.length} {choices[0].mode === "part" ? "parts" : "models"}
          </b>
        )}
      </label>
      <div id={id} hidden={!on}>
        {on && (
          <>
            <select
              aria-label="Suggested part"
              title="Use a suggested part and its main value. Undo to revert."
              value={ref?.id ?? ""}
              onChange={(e) =>
                update(
                  choose(
                    p,
                    choices.find((q) => q.id === e.target.value),
                  ),
                )
              }
            >
              <option value="">{p.advanced?.nickname && !ref ? modelName(p) : "Custom model"}</option>
              {choices.map((q) => (
                <option key={q.id} value={q.id}>
                  {ref === q && p.advanced?.nickname ? modelName(p) : q.id + " · " + q.summary}
                </option>
              ))}
            </select>
            {ref && <span className="mc-footprint-line">PCB · {fitted(p).pattern.code}</span>}
            <button className="mc-open" onClick={edit}>
              <Icon name="wave" size={16} />
              Tune &amp; compare <Icon name="chevron" size={14} />
            </button>
            {status?.warn && (
              <button className="mc-alert" title={status.detail} onClick={edit}>
                {status.detail}
              </button>
            )}
            <div className="mc-quick-pair">
              {fields.map((k) => (
                <FieldRow key={k} p={p} field={k} update={update} inline />
              ))}
            </div>
            <div className="mc-footnote">
              {ref ? ref.maker + (modified(p) ? " · edited" : "") + " · " : ""}
              {keys(p.k).length} settings · {status?.status}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
function Card({ q, selected, set }: { q: Profile; selected: boolean; set: () => void }) {
  return (
    <button
      type="button"
      className="mc-choice"
      onClick={set}
      aria-pressed={selected}
      aria-label={q.id}
      title={(selected ? "Reload " : "Preview ") + q.id + " · " + q.summary}
    >
      <span>
        {q.maker} · {q.housing}
      </span>
      <b>{q.id}</b>
      <span>{q.summary}</span>
      <i>{selected ? <Icon name="check" size={13} /> : null}</i>
    </button>
  );
}
function Checks({ data, loss }: { data: Assessment; loss?: number }) {
  const over = exceeded(data).length;
  return (
    <section className="mc-limits">
      <div className="mc-tools">
        <h3>Operating limits</h3>
        {data.checks.length > 0 && (
          <span data-warn={over > 0}>{over ? over + " outside range" : data.checks.length + " checked"}</span>
        )}
      </div>
      {data.checks.map((c) => {
        const pct = (100 * c.measured) / c.limit;
        return (
          <div
            className="mc-rating"
            data-warn={c.over}
            key={c.label}
            title={c.minimum ? "Minimum required" : "Measured against selected limit"}
          >
            <span>{c.label}</span>
            <i>
              <i style={{ width: Math.min(100, Math.max(0, pct)) + "%" }} />
            </i>
            <b>
              {c.over ? "! " : ""}
              {reading(c)}
            </b>
          </div>
        );
      })}
      {loss !== undefined && loss >= 0 && !data.checks.some((c) => c.unit === "W") && (
        <div className="mc-loss">
          Estimated loss <b>{precision(loss, "W")}</b>
        </div>
      )}
      {data.notes.map((msg) => (
        <p key={msg} className="mc-note">
          {msg}
        </p>
      ))}
      <p>
        Checks use this time window. Limits flag readings without clipping the waveform. Verify actual ratings
        and test conditions in the datasheet.
      </p>
    </section>
  );
}
function Tuner({
  p,
  field,
  select,
  update,
}: {
  p: Part;
  field: Field;
  select: (f: Field) => void;
  update: Update;
}) {
  const { label, unit } = description(p.k, field),
    value = resolve(p)![field];
  const [low, high] = bounds(p.k, field);
  const interval = useRef(value ? Math.abs(value) * 4 : 1);
  // Keep the axis fixed throughout a drag. Expand it if a typed value
  // falls outside the initial useful interval.
  const extent = Math.max(interval.current, Math.abs(value));
  interval.current = extent;
  const full = ["temp", "duty", "cold", "phase", "spread", "satDrop", "vtc"].includes(field);
  const min = full ? low : Math.max(low, -extent);
  const max = full ? high : Math.min(high, extent);
  return (
    <div className="mc-tune" title={description(p.k, field).help}>
      <div>
        <span>Adjust</span>
        <select value={field} aria-label="Parameter to tune" onChange={(e) => select(e.target.value as Field)}>
          {keys(p.k)
            .filter((k) => !binary(k) && !ratings.includes(k))
            .map((k) => (
              <option key={k} value={k}>
                {description(p.k, k).label}
              </option>
            ))}
        </select>
        <b>
          {+value.toPrecision(5)} {unit}
        </b>
      </div>
      <div>
        <span>{+min.toPrecision(3)}</span>
        <input
          type="range"
          min={min}
          max={max}
          step="any"
          aria-label={label + " fine adjustment"}
          aria-valuetext={value + " " + unit}
          value={value}
          onChange={(e) => {
            const n = +e.target.valueAsNumber.toPrecision(4);
            update(editValue(p, field, Math.max(min, Math.min(max, n))));
          }}
        />
        <span>{+max.toPrecision(3)}</span>
      </div>
    </div>
  );
}
type Props = {
  d: Design;
  p: Part;
  onBoard?: boolean;
  startup: boolean;
  cycles: number;
  apply: Update;
  close: () => void;
  primary: string;
};
export function ModelEditor({ d, p, cycles, startup, apply, close, primary, onBoard }: Props) {
  const [draft, update] = useState(() => (p.advanced?.enabled ? p : toggle(p, true)));
  const [enabled, enable] = useState(!!p.advanced?.enabled);
  const [initial, setInitial] = useState(startup);
  const [generation, refresh] = useState(0);
  const [expanded, expand] = useState(false);
  const [term, search] = useState("");
  const [tuned, point] = useState<Field>(quickFields(p)[0]);
  const [tab, view] = useState<"settings" | "scope">("settings");
  const [keep, preserve] = useState(false);
  const [saved, openSaved] = useState(false);
  const [invalid, markInvalid] = useState(false);
  const s = useDeferredValue(draft);
  const r = useMemo(() => simulate(replacePart(d, s), cycles, initial), [d, s, cycles, initial]);
  const ref = profileOf(draft),
    selected = modified(draft);
  const choices = suggestions(p);
  const more = choices.length > 4;
  const matching = choices.filter((q) =>
    (q.maker + " " + q.id + " " + q.summary + " " + q.housing)
      .toLowerCase()
      .includes(term.toLowerCase().trim()),
  );
  const visible = expanded ? matching : choices.slice(0, 4);
  if (ref && !expanded && !visible.includes(ref)) visible[3] = ref;
  const data = assess(s, r);
  const bad = exceeded(data);
  const issues = useRef<HTMLDivElement>(null);
  function inspectRatings() {
    view("scope");
    requestAnimationFrame(() => issues.current?.scrollIntoView({ block: "center", behavior: "instant" }));
  }
  const [name, , unit, , lo, hi] = devices[p.k];
  const thermals = keys(p.k).filter((k) => ["temp", "vtc", "tcr"].includes(k));
  const parameters = keys(p.k).filter((k) => !ratings.includes(k) && !thermals.includes(k));
  const checks = keys(p.k).filter((k) => ratings.includes(k));
  const external = p.k === "triac" && d.wires.flat().includes(p.id + ".2");
  function pick(q?: Profile) {
    const selected = choose(p, q);
    update(keep ? { ...selected, v: p.v } : selected);
    markInvalid(false);
    if (q) {
      expand(false);
      search("");
    }
    refresh((i) => i + 1);
  }
  return (
    <>
      <Modal label={"Component model for " + p.id} close={close}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (enabled) apply(draft);
          }}
          className="mc-form"
          onInput={(e) => markInvalid(!!e.currentTarget.querySelector("input:invalid"))}
          onBlur={(e) => {
            if (e.target instanceof HTMLInputElement && !e.target.validity.valid) markInvalid(true);
          }}
        >
          <header className="mc-header">
            <div className="mc-art">
              <PartArt kind={p.k} />
            </div>
            <div>
              <span className="mc-kicker">Component model · {p.id}</span>
              <h2>{name}</h2>
            </div>
            <div className="mc-title-value" key={generation}>
              {external ? (
                <b>External gate</b>
              ) : p.k === "sw" ? (
                <button type="button" onClick={() => update({ ...draft, v: 1 - draft.v })}>
                  {caption(draft)}
                </button>
              ) : (
                <>
                  <strong>{primary}</strong>
                  <NumberBox
                    value={draft.v}
                    range={limits[p.k] ?? [lo, hi]}
                    label={primary}
                    hint={"Main value for " + p.id}
                    unit={unit}
                    set={(v) => update({ ...draft, v })}
                  />
                </>
              )}
            </div>
            <button type="button" className="mc-close" aria-label="Close model editor" onClick={close}>
              <Icon name="close" />
            </button>
          </header>
          <div className="mc-mobile-tools">
            <button type="button" aria-pressed={tab === "settings"} onClick={() => view("settings")}>
              <Icon name="gear" size={16} /> Settings
            </button>
            <button type="button" aria-pressed={tab === "scope"} onClick={() => view("scope")}>
              <Icon name="wave" size={16} /> Preview{" "}
              {exceeded(data).length > 0 ? " · " + exceeded(data).length + " alerts" : ""}
            </button>
          </div>
          <div className="mc-body" data-pane={tab}>
            <div className="mc-settings">
              <div className="mc-tools">
                <h3>
                  {choices[0].mode === "mirror"
                    ? "Teaching models"
                    : choices[0].mode === "equivalent"
                      ? "Equivalent circuits"
                      : "Suggested parts"}
                </h3>
                <div className="mc-controls">
                  {more && (
                    <button
                      type="button"
                      className="mc-more"
                      aria-expanded={expanded}
                      onClick={() => {
                        expand(!expanded);
                        search("");
                      }}
                    >
                      {expanded ? "Show fewer" : "All " + choices.length + " parts"}
                    </button>
                  )}
                  <button
                    type="button"
                    className="mc-custom"
                    onClick={() => pick()}
                    title="Restore default additional parameters and the original main value"
                  >
                    <Icon name="loop" size={13} />
                    Defaults
                  </button>
                </div>
              </div>
              {expanded && (
                <input
                  type="search"
                  className="mc-find"
                  placeholder="Filter by part number, value or package…"
                  value={term}
                  onChange={(e) => search(e.target.value)}
                  aria-label="Filter suggested parts"
                />
              )}
              <div className="mc-options">
                {visible.map((q) => (
                  <Card key={q.id} q={q} selected={ref === q} set={() => pick(q)} />
                ))}
              </div>
              {!visible.length && <p className="mc-empty">No matching parts. Try another value or package.</p>}
              {["r", "l", "c"].includes(p.k) && (
                <label className="mc-hold">
                  <input
                    type="checkbox"
                    checked={keep}
                    onChange={(e) => {
                      preserve(e.target.checked);
                      update({ ...draft, v: e.target.checked ? p.v : (ref?.value ?? p.v) });
                    }}
                  />
                  Keep {p.id} at {caption(p)} when choosing a profile
                </label>
              )}
              {ref ? (
                <div className="mc-source">
                  <div className="mc-tools">
                    <strong>
                      {ref.id}
                      {selected ? " · edited" : ""}
                    </strong>
                    <a href={ref.source} target="_blank" rel="noreferrer">
                      {ref.mode === "mirror" ? "N-channel source" : "Data source"} ↗
                    </a>
                  </div>
                  <p>{ref.note}</p>
                </div>
              ) : (
                <div className="mc-custom-note">
                  <Icon name="bulb" size={18} />
                  <p>{modelTips[p.k]}</p>
                </div>
              )}
              <LandPreview part={draft} />
              <div className="mc-tools mc-field-heading">
                <h3>Electrical behavior</h3>
                {ref && (
                  <span>
                    <b>Sheet</b> = published · Fit = estimate
                  </span>
                )}
              </div>
              <div className="mc-fields" key={"electrical" + generation}>
                {parameters.map((field) => (
                  <FieldRow
                    key={field}
                    p={draft}
                    field={field}
                    update={update}
                    point={(f) => {
                      if (!ratings.includes(f)) point(f);
                    }}
                  />
                ))}
              </div>
              {thermals.length > 0 && (
                <>
                  <h3 className="mc-field-heading">Operating temperature</h3>
                  <div className="mc-fields" key={"temperature" + generation}>
                    {thermals.map((field) => (
                      <FieldRow
                        key={field}
                        p={draft}
                        field={field}
                        update={update}
                        point={(f) => {
                          if (!ratings.includes(f)) point(f);
                        }}
                      />
                    ))}
                  </div>
                </>
              )}
              {checks.length > 0 && (
                <>
                  <h3 className="mc-field-heading">Rating checks</h3>
                  <div className="mc-fields" key={"ratings" + generation}>
                    {checks.map((field) => (
                      <FieldRow
                        key={field}
                        p={draft}
                        field={field}
                        update={update}
                        point={(f) => {
                          if (!ratings.includes(f)) point(f);
                        }}
                      />
                    ))}
                  </div>
                </>
              )}
              <p className="mc-disclaimer">
                Teaching models approximate selected operating points. They omit production variation, damage
                and many temperature effects. Verify the exact package, pad dimensions and unused pins before
                fabrication.
              </p>
            </div>
            <div className="mc-insights" aria-busy={s !== draft}>
              <ModelScope
                d={d}
                p={p}
                draft={s}
                r={r}
                startup={initial}
                cycles={cycles}
                setStartup={setInitial}
                onBoard={onBoard}
              />
              <Tuner key={tuned + generation} p={draft} field={tuned} update={update} select={point} />
              {r.warnings.length > 0 && <p className="mc-note">{r.warnings.join(" ")}</p>}
              <div ref={issues}>
                <Checks data={data} loss={r.traces[p.id] ? r.losses?.[p.id] : undefined} />
              </div>
              {ref && (
                <div className="mc-custom-note">
                  <Icon name="bulb" size={18} />
                  <p>{modelTips[p.k]}</p>
                </div>
              )}
            </div>
          </div>
          <footer className="mc-footer">
            <div aria-live="polite">
              <strong>
                {p.id} · {modelName(draft)}
              </strong>
              <span>
                {p.v !== draft.v ? caption(p) + " → " + caption(draft) : "Main value unchanged"} · Only {p.id}{" "}
                changes
              </span>
              {!p.advanced?.enabled && (
                <label className="mc-enable">
                  <input type="checkbox" checked={enabled} onChange={(e) => enable(e.target.checked)} />
                  Enable additional parameters for {p.id}
                </label>
              )}
            </div>
            {bad.length > 0 && (
              <button
                type="button"
                className="mc-review-limits"
                title={bad.map((c) => c.label + " " + reading(c)).join(" · ")}
                onClick={inspectRatings}
              >
                Review {bad.length} {bad.length === 1 ? "limit" : "limits"} ↓
              </button>
            )}
            <button
              className="mc-presets"
              type="button"
              onClick={(e) => {
                if (e.currentTarget.form?.reportValidity()) openSaved(true);
              }}
            >
              <Icon name="copy" size={15} />
              My presets
            </button>
            <button type="button" onClick={close}>
              Cancel
            </button>
            <button
              className="mc-primary"
              type="submit"
              disabled={!enabled}
              title={invalid ? "Fix the highlighted values first" : "Apply this preview only to " + p.id}
              onClick={(e) => {
                if (e.currentTarget.form?.querySelector("input:invalid")) view("settings");
              }}
            >
              <Icon name="check" size={17} />
              {onBoard ? "Review PCB change" : "Apply model"}
            </button>
          </footer>
        </form>
      </Modal>
      {saved && (
        <SavedModels
          p={draft}
          keep={keep}
          close={() => openSaved(false)}
          use={(q) => {
            update(q);
            refresh((i) => i + 1);
            expand(false);
            search("");
            openSaved(false);
          }}
        />
      )}
    </>
  );
}
