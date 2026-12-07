import { defineLesson, label, type Params } from "@primer/kit";
import { addCommit, AREA, drawAreas, find, headId, oneline, play, record, type AreaState } from "../parts";

function start(): AreaState {
  const s: AreaState = {
    repo: true,
    files: [
      { name: "README.md", work: "clean", staged: false },
      { name: "app.py", work: "clean", staged: false },
    ],
    graph: { commits: [], branches: { main: "" }, head: "main" },
  };
  addCommit(s.graph, "Add notes");
  addCommit(s.graph, "Add search");
  return s;
}

const MODES = {
  "--soft": "Undo the commit, keep the changes staged",
  "--mixed": "Undo the commit and unstage (the default)",
  "--hard": "Undo the commit and throw the changes away",
} as const;

function script(p: Params) {
  const mode = String(p.mode) as keyof typeof MODES;
  return record(start(), [
    [0, "git log --oneline", (s) => oneline(s.graph)],
    [1, `git reset ${mode} HEAD~1`, (s) => {
      const g = s.graph;
      const undone = find(g, headId(g));
      undone.ghost = true;
      g.branches.main = undone.parents[0];
      const app = s.files[1];
      if (mode === "--soft") { app.work = "staged"; app.staged = true; return []; }
      if (mode === "--mixed") { app.work = "modified"; return ["Unstaged changes after reset:", "M\tapp.py"]; }
      return [`HEAD is now at ${g.branches.main} Add notes`];
    }],
    [2, "git status", (s) => {
      if (mode === "--soft") return ["On branch main", "Changes to be committed:", "    modified:   app.py"];
      if (mode === "--mixed") return ["On branch main", "Changes not staged for commit:", "    modified:   app.py"];
      return ["On branch main", "nothing to commit, working tree clean"];
    }],
    [3, "git log --oneline", (s) => oneline(s.graph)],
  ]);
}

export default defineLesson({
  id: "undo",
  title: "Undo a commit",
  summary: (
    <>
      Committed too soon? <code>git reset HEAD~1</code> moves your branch back one commit. The flag decides what happens to
      that commit's changes: kept and staged, kept but unstaged, or thrown away.
    </>
  ),
  bullets: [
    { icon: "spark", text: <>Click <code>--mixed</code> in the code to try each mode</> },
    { icon: "eye", text: <>Watch where <code>app.py</code>'s change ends up</> },
    { icon: "bolt", text: <><code>--hard</code> deletes uncommitted work. There's no undo for that</> },
  ],
  params: [{ key: "mode", label: "Mode", options: Object.keys(MODES), initial: "--mixed", control: true }],
  codeLang: "sh",
  code: `git log --oneline
git reset {{mode}} HEAD~1
git status
git log --oneline`,
  simulate: ({ params, t, running }) => play(start(), script(params), t, running),
  scene: ({ sim }) => {
    const ghost = sim.state.graph.commits.find((c) => c.ghost);
    return {
      prims: [
        ...drawAreas(sim.state),
        label([AREA.work + 32, 8, 1], "app.py", "The file with the change\nwe're undoing.", { dx: -12, dy: -40 }),
        ...(ghost
          ? [label([AREA.repo + 10 + 22, 13, 3], "Orphaned commit", "Still in .git for a while,\nbut no branch points to it.", { dx: 14, dy: -30 })]
          : []),
      ],
    };
  },
  thumb: { prims: drawAreas({ ...start(), files: [{ name: "app.py", work: "modified", staged: false }] }).slice(0, 4) },
  widget: ({ params }) => <div className="note"><b>{String(params.mode)}</b>: {MODES[String(params.mode) as keyof typeof MODES]}.</div>,
  tabs: [
    {
      label: "Other undos",
      content: (
        <div className="overview">
          <table className="ref-table">
            <tbody>
              <tr><td>git restore file</td><td>Throw away edits in your folder since the last commit</td></tr>
              <tr><td>git restore --staged file</td><td>Unstage, but keep the edits</td></tr>
              <tr><td>git commit --amend</td><td>Redo the last commit (fix its message or add a forgotten file)</td></tr>
              <tr><td>git revert &lt;commit&gt;</td><td>Make a new commit that undoes an old one. Safe on shared branches</td></tr>
              <tr><td>git reflog</td><td>List where HEAD has been, to rescue "lost" commits</td></tr>
            </tbody>
          </table>
          <div className="note">Only reset commits you haven't pushed yet. Once others have them, use <code>git revert</code>.</div>
        </div>
      ),
    },
  ],
});
