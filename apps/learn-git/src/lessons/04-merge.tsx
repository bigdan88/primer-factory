import { defineLesson, label, type Params } from "@primer/kit";
import { addCommit, commitTop, drawGraph, find, headId, isAncestor, play, record, slab, type Graph } from "../parts";
import { withFeature } from "./03-branch";

const QUIET = "# main hasn't moved";
const BUSY = `git commit -am "Fix typo"`;

function script(p: Params) {
  const busy = p.main === BUSY;
  let mergeKind = "";
  return record(withFeature(), [
    [0, busy ? BUSY : null, (g) => {
      if (!busy) return;
      const c = addCommit(g, "Fix typo");
      return [`[main ${c.id}] Fix typo`, " 1 file changed, 1 insertion(+), 1 deletion(-)"];
    }],
    [1, "git merge feature", (g) => {
      const ours = headId(g), theirs = g.branches.feature;
      if (isAncestor(g, ours, theirs)) {
        mergeKind = "ff";
        g.branches.main = theirs;
        return [`Updating ${ours}..${theirs}`, "Fast-forward", " theme.css | 14 ++++++++++++++", " 1 file changed, 14 insertions(+)"];
      }
      mergeKind = "merge";
      addCommit(g, "Merge branch 'feature'", { parents: [ours, theirs], lane: 0 });
      return ["Merge made by the 'ort' strategy.", " theme.css | 14 ++++++++++++++", " 1 file changed, 14 insertions(+)"];
    }],
    [2, "git log --oneline --graph", (g) => graphLog(g, mergeKind)],
    [3, "git branch -d feature", (g) => {
      const id = g.branches.feature;
      delete g.branches.feature;
      return [`Deleted branch feature (was ${id}).`];
    }],
  ]);
}

/** What `git log --graph` prints for the two outcomes. */
function graphLog(g: Graph, kind: string): string[] {
  const c = (i: number) => g.commits[i];
  const [c1, c2, f1, f2] = [c(0), c(1), c(2), c(3)];
  if (kind === "ff") {
    return [`* ${f2.id} (HEAD -> main, feature) ${f2.msg}`, `* ${f1.id} ${f1.msg}`, `* ${c2.id} ${c2.msg}`, `* ${c1.id} ${c1.msg}`];
  }
  const fix = c(4), m = find(g, headId(g));
  return [
    `*   ${m.id} (HEAD -> main) ${m.msg}`, "|\\", `| * ${f2.id} (feature) ${f2.msg}`, `| * ${f1.id} ${f1.msg}`,
    `* | ${fix.id} ${fix.msg}`, "|/", `* ${c2.id} ${c2.msg}`, `* ${c1.id} ${c1.msg}`,
  ];
}

export default defineLesson({
  id: "merge",
  title: "Merge it back",
  summary: (
    <>
      <code>git merge</code> brings another branch's work into the one you're on. If <code>main</code> hasn't moved since you
      branched, Git just slides the name forward (a fast-forward). If both sides have new commits, it ties them together with
      a merge commit that has two parents.
    </>
  ),
  bullets: [
    { icon: "spark", text: <>Click the first line of code to switch between the two cases</> },
    { icon: "loop", text: <>Fast-forward: no new commit, just a moved name</> },
    { icon: "chip", text: <>Merge commit: one commit, two parents</> },
  ],
  params: [{ key: "main", label: "Meanwhile on main", options: [QUIET, BUSY], initial: QUIET }],
  codeLang: "sh",
  code: `{{main}}
git merge feature
git log --oneline --graph
git branch -d feature`,
  simulate: ({ params, t, running }) => play(withFeature(), script(params), t, running),
  scene: ({ sim }) => {
    const g = sim.state;
    const merge = g.commits.find((c) => c.parents.length === 2);
    return {
      prims: [
        slab(-14, -46, 128, 76, "Repository", { sub: `${g.commits.length} commits` }),
        ...drawGraph(g),
        ...(merge
          ? [label(commitTop(merge), "Merge commit", "Two parents: one from\neach branch.", { dx: 16, dy: -24 })]
          : []),
      ],
    };
  },
  thumb: (() => {
    const g = withFeature();
    addCommit(g, "fix");
    addCommit(g, "m", { parents: [headId(g), g.branches.feature] });
    return { prims: drawGraph(g, { hideHead: true }) };
  })(),
  tabs: [
    {
      label: "Conflicts",
      content: (
        <div className="overview">
          <p>
            If both branches changed the <b>same lines</b> of the same file, Git can't pick a winner. It stops, marks the spot
            in the file, and asks you to choose:
          </p>
          <pre className="snippet">{`<<<<<<< HEAD
color: navy;
=======
color: black;
>>>>>>> feature`}</pre>
          <p>Edit the file to what it should be, then <code>git add</code> it and <code>git commit</code> to finish the merge.</p>
        </div>
      ),
    },
  ],
});
