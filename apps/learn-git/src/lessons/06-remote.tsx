import { defineLesson, label, type Params } from "@primer/kit";
import { COLORS, drawGraph, hash, slab, play, record, type Commit, type Graph } from "../parts";

const ALONE = "# nobody else pushed";
const TEAM = "# a teammate pushed first";

interface World { local: Graph; origin: Graph }

const mk = (msg: string, parents: string[], col: number, lane = 0, color: string = COLORS.main): Commit => ({
  id: hash(msg + parents.join()), msg, parents, col, lane, color,
});

function start(team: boolean): World {
  const c1 = mk("Start app", [], 0);
  const c2 = mk("Add login", [c1.id], 1);
  const local: Graph = { commits: [c1, c2], branches: { main: c2.id }, head: "main", remotes: { "origin/main": c2.id } };
  const origin: Graph = { commits: [{ ...c1 }, { ...c2 }], branches: { main: c2.id }, head: "main" };
  if (team) {
    const t1 = mk("Fix footer", [c2.id], 2, 0, COLORS.team);
    origin.commits.push(t1);
    origin.branches.main = t1.id;
  }
  return { local, origin };
}

const URL = "git.example.com:you/app.git";

function script(p: Params) {
  const team = p.who === TEAM;
  let pushed = false;
  return record(start(team), [
    [0, null, () => {}],
    [1, `git commit -am "Add search"`, (w) => {
      const tip = w.local.branches.main;
      const c = mk("Add search", [tip], 2);
      w.local.commits.push(c);
      w.local.branches.main = c.id;
      return [`[main ${c.id}] Add search`, " 2 files changed, 31 insertions(+)"];
    }],
    [2, "git push", (w) => {
      if (team) {
        return [`To ${URL}`, " ! [rejected]        main -> main (fetch first)", "error: failed to push some refs", "hint: the remote has work that you do not have locally."];
      }
      return push(w);
    }],
    [3, "git pull --rebase", (w) => {
      if (!team) return ["Current branch main is up to date."];
      const t1 = w.origin.commits[2];
      const mine = w.local.commits[2];
      mine.ghost = true;
      mine.lane = 1;
      w.local.commits.push({ ...t1, col: 2 });
      mine.col = 2;
      const rebased = mk("Add search", [t1.id], 3);
      w.local.commits.push(rebased);
      w.local.branches.main = rebased.id;
      w.local.remotes = { "origin/main": t1.id };
      return [`From ${URL}`, `   ${w.local.commits[1].id}..${t1.id}  main -> origin/main`, "Successfully rebased and updated refs/heads/main."];
    }],
    [4, "git push", (w) => (team ? push(w) : ["Everything up-to-date"])],
  ]);

  function push(w: World) {
    if (pushed) return ["Everything up-to-date"];
    pushed = true;
    const tip = w.local.commits.find((c) => c.id === w.local.branches.main)!;
    const before = w.origin.branches.main;
    w.origin.commits.push({ ...tip, col: Math.max(...w.origin.commits.map((c) => c.col)) + 1, lane: 0, ghost: false });
    w.origin.branches.main = tip.id;
    w.local.remotes = { "origin/main": tip.id };
    return [`To ${URL}`, `   ${before}..${tip.id}  main -> main`];
  }
}

const LOCAL_Y = 0;
const ORIGIN_Y = -84;

export default defineLesson({
  id: "remote",
  title: "Share with a remote",
  summary: (
    <>
      A remote is another copy of the repository, usually on a server your team shares. <code>git push</code> sends your new
      commits up. If someone pushed first, Git refuses rather than lose their work, so you <code>pull</code> their commits
      down, replay yours on top, and push again.
    </>
  ),
  bullets: [
    { icon: "spark", text: <>Click the first line of code to add a teammate</> },
    { icon: "plug", text: <>The grey <code>origin/main</code> tag is your laptop's memory of the server</> },
    { icon: "loop", text: <><code>--rebase</code> re-applies your commit on top of theirs</> },
  ],
  params: [{ key: "who", label: "Teammates", options: [ALONE, TEAM], initial: TEAM }],
  codeLang: "sh",
  code: `{{who}}
git commit -am "Add search"
git push
git pull --rebase
git push`,
  simulate: ({ params, t, running }) => play(start(params.who === TEAM), script(params), t, running),
  scene: ({ sim }) => {
    const w = sim.state;
    return {
      prims: [
        slab(-14, ORIGIN_Y - 34, 96, 54, "origin", { sub: "the shared server", color: "#ddd6c6" }),
        slab(-14, LOCAL_Y - 36, 96, 66, "Your laptop", { sub: "local repository" }),
        ...drawGraph(w.origin, { origin: [0, ORIGIN_Y, 0], hideHead: true }),
        ...drawGraph(w.local, { origin: [0, LOCAL_Y, 0] }),
        label([72, ORIGIN_Y - 12, 0], "Remote", "Everyone pushes to and\npulls from here.", { dx: 16, dy: -20 }),
        label([72, LOCAL_Y - 12, 0], "Local", "Your own full copy, with\nall of the history.", { dx: 16, dy: -20 }),
      ],
    };
  },
  thumb: (() => {
    const w = start(true);
    return {
      prims: [
        slab(-8, ORIGIN_Y - 10, 52, 22, ""),
        slab(-8, LOCAL_Y - 10, 52, 22, ""),
        ...drawGraph({ ...w.origin, branches: {} }, { origin: [0, ORIGIN_Y, 0], hideHead: true }),
        ...drawGraph({ ...w.local, branches: {}, remotes: {} }, { origin: [0, LOCAL_Y, 0], hideHead: true }),
      ],
    };
  })(),
  tabs: [
    {
      label: "Clone & fetch",
      content: (
        <div className="overview">
          <table className="ref-table">
            <tbody>
              <tr><td>git clone url</td><td>Copy a remote repository to your machine, with all its history</td></tr>
              <tr><td>git fetch</td><td>Download new commits and move <code>origin/main</code>, without touching your work</td></tr>
              <tr><td>git pull</td><td>Fetch, then combine with your branch (merge, or rebase with <code>--rebase</code>)</td></tr>
              <tr><td>git push</td><td>Upload your commits and move the remote's branch</td></tr>
              <tr><td>git remote -v</td><td>List the remotes this repository knows about</td></tr>
            </tbody>
          </table>
        </div>
      ),
    },
  ],
});
