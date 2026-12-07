import { defineLesson, label, type Params } from "@primer/kit";
import { addCommit, AREA, drawAreas, play, record, STATUS, type AreaState } from "../parts";

const init: AreaState = { repo: false, files: [], graph: { commits: [], branches: { main: "" }, head: "main" } };

function script(p: Params) {
  const what = String(p.what), msg = String(p.msg);
  const stagedNames = (s: AreaState) => s.files.filter((f) => f.staged).map((f) => f.name);
  return record(init, [
    [0, "git init", (s) => { s.repo = true; return ["Initialized empty Git repository in ~/notes/.git/"]; }],
    [1, `echo "# Notes" > README.md`, (s) => { s.files.push({ name: "README.md", work: "untracked", staged: false }); }],
    [2, `echo "print('hi')" > app.py`, (s) => { s.files.push({ name: "app.py", work: "untracked", staged: false }); }],
    [3, "git status", (s) => ["On branch main", "No commits yet", "Untracked files:", ...s.files.map((f) => `    ${f.name}`)]],
    [4, `git add ${what}`, (s) => {
      for (const f of s.files) if (what === "." || f.name === what) { f.staged = true; f.work = "staged"; }
    }],
    [5, "git status", (s) => [
      "Changes to be committed:",
      ...stagedNames(s).map((n) => `    new file:   ${n}`),
      ...(s.files.some((f) => !f.staged) ? ["Untracked files:", ...s.files.filter((f) => !f.staged).map((f) => `    ${f.name}`)] : []),
    ]],
    [6, `git commit -m "${msg}"`, (s) => {
      const names = stagedNames(s);
      const c = addCommit(s.graph, msg);
      for (const f of s.files) if (f.staged) { f.staged = false; f.work = "clean"; }
      return [`[main (root-commit) ${c.id}] ${msg}`, ` ${names.length} file${names.length > 1 ? "s" : ""} changed`, ...names.map((n) => ` create mode 100644 ${n}`)];
    }],
  ]);
}

export default defineLesson({
  id: "areas",
  title: "Three places a file lives",
  summary: (
    <>
      Git watches a folder. Your files sit in the working directory. <code>git add</code> copies a change into the staging area,
      a waiting room for your next snapshot. <code>git commit</code> saves everything in the waiting room into the repository.
    </>
  ),
  bullets: [
    { icon: "eye", text: <>Run the commands and watch each file move</> },
    { icon: "spark", text: <>Click <code>README.md</code> in the code to stage both files with <code>.</code></> },
    { icon: "book", text: <>The colour on each card is what <code>git status</code> calls it</> },
  ],
  params: [
    { key: "what", label: "Add", options: ["README.md", "."], initial: "README.md" },
    { key: "msg", label: "Message", options: ["Add notes", "First commit", "Start project"], initial: "Add notes" },
  ],
  codeLang: "sh",
  code: `git init
echo "# Notes" > README.md
echo "print('hi')" > app.py
git status
git add {{what}}
git status
git commit -m "{{msg}}"`,
  simulate: ({ params, t, running }) => play(init, script(params), t, running),
  scene: ({ sim }) => ({
    prims: [
      ...drawAreas(sim.state),
      label([AREA.repo + 50, 4, 0], ".git folder", "Where every commit is kept.\nDelete it and the history is gone.", { dx: 14, dy: -26 }),
    ],
  }),
  thumb: {
    prims: drawAreas({ repo: true, files: [{ name: "a", work: "staged", staged: true }], graph: { commits: [], branches: {}, head: "main" } }),
  },
  widget: () => (
    <div className="legend">
      {Object.values(STATUS).map((s) => (
        <span key={s.label}><i style={{ background: s.color }} />{s.label}</span>
      ))}
    </div>
  ),
  tabs: [
    {
      label: "Why stage?",
      content: (
        <div className="overview">
          <p>
            Staging lets you choose what goes into a commit. You might fix a bug and tidy some comments in the same sitting, but
            commit them separately so each snapshot tells one story.
          </p>
          <div className="note">
            Strictly speaking, the staging area always holds a full copy of your project. <code>git status</code> only lists the
            places where it differs from your folder or from the last commit, and that's what the cards show.
          </div>
        </div>
      ),
    },
  ],
});
