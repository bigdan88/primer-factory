import { defineLesson, label, type Params } from "@primer/kit";
import { addCommit, COLORS, commitTop, drawGraph, find, headId, play, record, slab, type Graph } from "../parts";

export function baseGraph(): Graph {
  const g: Graph = { commits: [], branches: { main: "" }, head: "main" };
  addCommit(g, "Start app");
  addCommit(g, "Add login");
  return g;
}

/** Two commits on a new branch, starting from main. Shared with the merge lesson. */
export function withFeature(name = "feature"): Graph {
  const g = baseGraph();
  g.branches[name] = headId(g);
  g.head = name;
  addCommit(g, "Add dark theme", { lane: 1, color: COLORS.feature });
  addCommit(g, "Tweak colours");
  g.head = "main";
  return g;
}

function script(p: Params) {
  const name = String(p.name);
  return record(baseGraph(), [
    [0, `git switch -c ${name}`, (g) => { g.branches[name] = headId(g); g.head = name; return [`Switched to a new branch '${name}'`]; }],
    [2, "git add theme.css", () => {}],
    [3, `git commit -m "Add dark theme"`, (g) => {
      const c = addCommit(g, "Add dark theme", { lane: 1, color: COLORS.feature });
      return [`[${name} ${c.id}] Add dark theme`, " 1 file changed, 12 insertions(+)", " create mode 100644 theme.css"];
    }],
    [5, `git commit -am "Tweak colours"`, (g) => {
      const c = addCommit(g, "Tweak colours");
      return [`[${name} ${c.id}] Tweak colours`, " 1 file changed, 2 insertions(+), 2 deletions(-)"];
    }],
    [6, "git switch main", (g) => { g.head = "main"; return ["Switched to branch 'main'"]; }],
    [7, "git branch", (g) => Object.keys(g.branches).sort().map((b) => `${b === g.head ? "*" : " "} ${b}`)],
  ]);
}

export default defineLesson({
  id: "branch",
  title: "Branch off",
  summary: (
    <>
      A branch is a movable name for a commit, nothing more. Making one is instant and free. New commits go wherever{" "}
      <code>HEAD</code> points, so you can try an idea on its own line of history while <code>main</code> stays untouched.
    </>
  ),
  bullets: [
    { icon: "spark", text: <><code>git switch -c</code> creates a branch and moves HEAD onto it</> },
    { icon: "pin", text: <>The red tag shows where HEAD is: that's where the next commit lands</> },
    { icon: "eye", text: <>Click the branch name in the code to rename it</> },
  ],
  params: [{ key: "name", label: "Branch name", options: ["feature", "dark-mode", "experiment"], initial: "dark-mode" }],
  codeLang: "sh",
  code: `git switch -c {{name}}
# ... create theme.css ...
git add theme.css
git commit -m "Add dark theme"
# ... edit theme.css ...
git commit -am "Tweak colours"
git switch main
git branch`,
  simulate: ({ params, t, running }) => play(baseGraph(), script(params), t, running),
  scene: ({ sim }) => {
    const g = sim.state;
    return {
      prims: [
        slab(-14, -46, 106, 76, "Repository", { sub: `${g.commits.length} commits` }),
        ...drawGraph(g),
        label(commitTop(find(g, g.commits[1].id)), "Fork point", "Both branches share\neverything up to here.", { dx: -16, dy: -30 }),
        ...(g.commits.length > 2 ? [label(commitTop(g.commits[g.commits.length - 1]), "Branch commits", "Only this branch\nknows about these.", { dx: 16, dy: -20 })] : []),
      ],
    };
  },
  thumb: { prims: drawGraph(withFeature(), { hideHead: true }) },
});
