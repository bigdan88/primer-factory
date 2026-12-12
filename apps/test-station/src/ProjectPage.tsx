import { useEffect, useState } from "react";
import { readFixture, type FixtureFile, type Run } from "./model";
import { STAGES, numbered, formatBuild, nextBuilds, checkProject, buildsOf, type Build, type Project, type Stage } from "./projects";
import { loadRuns } from "./history";
import { TIP } from "./tips";

export interface NewProject { name: string; build: Build; version: string; fixture: FixtureFile; copyFrom?: string }

export function ProjectPage({ projects, current, update, open, create, remove, duplicate, running, sample, version }: {
  projects: Project[]; current: Project; running: boolean;
  update: (p: Project) => void; open: (id: string) => void; create: (p: NewProject) => void;
  remove: (id: string) => void; duplicate: (id: string) => void;
  /** the sample fixture, for new projects */
  sample: FixtureFile | null;
  /** bumps when a run is stored */
  version: number;
}) {
  const [runs, setRuns] = useState<Run[]>([]);
  useEffect(() => { loadRuns(current.id).then(setRuns).catch(() => setRuns([])); }, [current.id, version]);
  const builds = buildsOf(runs);

  return (
    <div className="ts-project">
      <CurrentProject key={current.id} p={current} projects={projects} update={update} running={running} />

      <section className="panel">
        <div className="panel-head"><h3>Builds tested · {current.name}</h3></div>
        <div className="lab-body">
          {builds.length ? (
            <table className="ts-wiring">
              <thead><tr><th>Build</th><th>Board versions</th><th>Runs</th></tr></thead>
              <tbody>{builds.map((b) => <tr key={b.build}><td className="mono">{b.build || <em className="dim">no build (before projects)</em>}</td><td className="mono">{b.versions.join(", ") || "—"}</td><td>{b.runs}</td></tr>)}</tbody>
            </table>
          ) : <p className="ts-note">No runs yet. Every run records the build and board version set above; History can filter and compare yield by build.</p>}
        </div>
      </section>

      <section className="panel">
        <div className="panel-head"><h3>All projects · {projects.length}</h3></div>
        <div className="lab-body">
          <table className="ts-wiring ts-projects">
            <thead><tr><th>Project</th><th>Build</th><th>Version</th><th>Fixture</th><th /></tr></thead>
            <tbody>{projects.map((p) => <ProjectRow key={p.id} p={p} isCurrent={p.id === current.id} only={projects.length === 1} running={running} open={open} duplicate={duplicate} remove={remove} />)}</tbody>
          </table>
        </div>
      </section>

      <NewProjectForm projects={projects} current={current} sample={sample} create={create} running={running} />
    </div>
  );
}

function BuildPicker({ build, set }: { build: Build; set: (b: Build) => void }) {
  return (
    <span className="ts-build">
      <select value={build.stage} onChange={(e) => { const stage = e.target.value as Stage; set({ stage, n: numbered(stage) ? build.n ?? 1 : undefined }); }}>
        {STAGES.map((s) => <option key={s}>{s}</option>)}
      </select>
      <input className="ts-num" type="number" min={1} value={build.n ?? ""} placeholder={numbered(build.stage) ? "1" : "—"} data-tip={numbered(build.stage) ? "Build number: PB builds are numbered (PB1, PB2…)." : "Optional build number, for example EB1, EB2."}
        onChange={(e) => set({ ...build, n: e.target.value === "" ? undefined : Math.max(0, Math.floor(+e.target.value)) })} />
      <b className="mono">{formatBuild(build)}</b>
    </span>
  );
}

function CurrentProject({ p, projects, update, running }: { p: Project; projects: Project[]; update: (p: Project) => void; running: boolean }) {
  const [d, setD] = useState(p);
  const err = checkProject(d, projects);
  const dirty = d.name !== p.name || formatBuild(d.build) !== formatBuild(p.build) || d.version !== p.version;
  const save = () => { if (!err) update({ ...d, name: d.name.trim(), version: d.version.trim() }); };
  return (
    <section className="panel">
      <div className="panel-head"><h3>This project</h3>
        <button className="ts-big go" disabled={!dirty || !!err || running} onClick={save}>Save</button>
      </div>
      <div className="lab-body">
        <div className="ts-opsetup-grid">
          <label>Name</label><span><input value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} /></span>
          <label>Build</label>
          <span><BuildPicker build={d.build} set={(build) => setD({ ...d, build })} />
            {nextBuilds(p.build).map((b) => <button key={formatBuild(b)} className="lab-clear" data-tip={TIP.nextBuild} onClick={() => setD({ ...d, build: b })}>→ {formatBuild(b)}</button>)}</span>
          <label>Board version</label>
          <span><input className="mono" value={d.version} placeholder="e.g. A, 1.2, R03" onChange={(e) => setD({ ...d, version: e.target.value })} />
            <em className="ts-note">As your team writes it: PCB revision, hardware version, BOM variant.</em></span>
          <label>Fixture</label><span className="mono">{p.fixture.board} · {p.fixture.probes.length} probes · {p.fixture.side}</span>
        </div>
        {err && <p className="ts-op-err">{err}</p>}
        <p className="ts-note">Builds go PB1, PB2… → FOT → EB → PP → MB → MP. Every run from now on records the build and board version, so change them here when the next build arrives. Runs already stored keep the ones they were tested with.</p>
      </div>
    </section>
  );
}

function ProjectRow({ p, isCurrent, only, running, open, duplicate, remove }: {
  p: Project; isCurrent: boolean; only: boolean; running: boolean;
  open: (id: string) => void; duplicate: (id: string) => void; remove: (id: string) => void;
}) {
  const [confirm, setConfirm] = useState(false);
  const [count, setCount] = useState<number | null>(null);
  useEffect(() => { if (confirm) loadRuns(p.id).then((r) => setCount(r.length)).catch(() => setCount(0)); }, [confirm, p.id]);
  return <>
    <tr className={isCurrent ? "on" : ""}>
      <td><b>{p.name}</b>{isCurrent && <span className="ts-badge op">open</span>}</td>
      <td className="mono">{formatBuild(p.build)}</td><td className="mono">{p.version || "—"}</td>
      <td className="mono dim">{p.fixture.board}</td>
      <td className="ts-row-btns">
        {!isCurrent && <button className="lab-clear" disabled={running} onClick={() => open(p.id)}>Open</button>}
        <button className="lab-clear" disabled={running} onClick={() => duplicate(p.id)} data-tip={TIP.duplicate}>Duplicate</button>
        {!isCurrent && !only && <button className="lab-clear" disabled={running} onClick={() => setConfirm(!confirm)}>Delete…</button>}
      </td>
    </tr>
    {confirm && <tr className="ts-run-detail"><td colSpan={5}>
      <div className="ts-confirm">
        <span>Delete <b>{p.name}</b>? Its sequence, bench, operator and bring-up settings go. {count == null ? "" : count ? `It has ${count} stored run${count > 1 ? "s" : ""}.` : "It has no stored runs."}</span>
        <button className="lab-clear danger" onClick={() => remove(p.id)}>{count ? `Delete it and its ${count} runs` : "Delete"}</button>
        <button className="lab-clear" onClick={() => setConfirm(false)}>Cancel</button>
      </div>
      {!!count && <p className="ts-note">This can't be undone. To keep the results, open the project and export History's CSV first.</p>}
    </td></tr>}
  </>;
}

function NewProjectForm({ projects, current, sample, create, running }: {
  projects: Project[]; current: Project; sample: FixtureFile | null; create: (p: NewProject) => void; running: boolean;
}) {
  const blank = (): { name: string; build: Build; version: string } => ({ name: "", build: { stage: "PB", n: 1 }, version: "" });
  const [d, setD] = useState(blank);
  const [src, setSrc] = useState<"current" | "sample" | "file">("current");
  const [file, setFile] = useState<FixtureFile | null>(null);
  const [fileErr, setFileErr] = useState("");
  const [copy, setCopy] = useState(true);
  const fixture = src === "current" ? current.fixture : src === "sample" ? sample : file;
  const err = checkProject({ id: "", ...d }, projects) ?? (fixture ? null : src === "file" ? "Open a fixture.json from Fixture Lab." : "The sample fixture hasn't loaded.");
  const go = () => {
    if (err || !fixture) return;
    create({ name: d.name.trim(), build: d.build, version: d.version.trim(), fixture, copyFrom: copy ? current.id : undefined });
    setD(blank()); setFile(null);
  };
  return (
    <section className="panel">
      <div className="panel-head"><h3>New project</h3><button className="ts-big go" disabled={!!err || running} onClick={go}>Create and open</button></div>
      <div className="lab-body">
        <div className="ts-opsetup-grid">
          <label>Name</label><span><input value={d.name} placeholder="product or board name" onChange={(e) => setD({ ...d, name: e.target.value })} /></span>
          <label>Build</label><span><BuildPicker build={d.build} set={(build) => setD({ ...d, build })} /></span>
          <label>Board version</label><span><input className="mono" value={d.version} placeholder="e.g. A" onChange={(e) => setD({ ...d, version: e.target.value })} /></span>
          <label>Fixture</label>
          <span className="ts-col">
            <label className="ts-check"><input type="radio" checked={src === "current"} onChange={() => setSrc("current")} /> same as {current.name} ({current.fixture.board})</label>
            <label className="ts-check"><input type="radio" checked={src === "file"} onChange={() => setSrc("file")} /> a fixture.json from Fixture Lab
              {src === "file" && <input type="file" accept=".json" onChange={async (e) => { const f = e.target.files?.[0]; if (!f) return; try { setFile(readFixture(await f.text())); setFileErr(""); } catch (x) { setFile(null); setFileErr((x as Error).message); } }} />}</label>
            {fileErr && <em className="ts-op-err">{fileErr}</em>}
            {file && src === "file" && <em className="ts-ok">{file.board} · {file.probes.length} probes</em>}
            <label className="ts-check"><input type="radio" checked={src === "sample"} onChange={() => setSrc("sample")} /> the sample (Elk Pi)</label>
          </span>
          <label>Settings</label>
          <label className="ts-check"><input type="checkbox" checked={copy} onChange={(e) => setCopy(e.target.checked)} /> start from {current.name}'s sequence, bench and operator settings</label>
        </div>
        {copy && fixture && fixture.board !== current.fixture.board && <p className="ts-note ts-warn">The fixture differs from {current.name}'s: check the copied sequence's probes and the meter channels on the Wiring and Bench pages.</p>}
        {d.name && err && <p className="ts-op-err">{err}</p>}
      </div>
    </section>
  );
}
