import { defineLesson, label, type Params } from "@primer/kit";
import { addCommit, commitTop, drawGraph, find, headId, oneline, play, record, slab, type Graph } from "../parts";

function start(): Graph {
  const g: Graph = { commits: [], branches: { main: "" }, head: "main" };
  addCommit(g, "Start list", { snap: [] });
  return g;
}

function script(p: Params) {
  const a = String(p.a), b = String(p.b);
  let detachedFrom = "";
  return record(start(), [
    [0, `echo "${a}" >> list.txt`, () => {}],
    [1, `git commit -am "Add ${a}"`, (g) => {
      const c = addCommit(g, `Add ${a}`, { snap: [...(find(g, headId(g)).snap ?? []), a] });
      return [`[main ${c.id}] Add ${a}`, " 1 file changed, 1 insertion(+)"];
    }],
    [2, `echo "${b}" >> list.txt`, () => {}],
    [3, `git commit -am "Add ${b}"`, (g) => {
      const c = addCommit(g, `Add ${b}`, { snap: [...(find(g, headId(g)).snap ?? []), b] });
      return [`[main ${c.id}] Add ${b}`, " 1 file changed, 1 insertion(+)"];
    }],
    [4, "git log --oneline", (g) => oneline(g)],
    [5, "git switch --detach HEAD~1", (g) => {
      detachedFrom = headId(g);
      const prev = find(g, find(g, detachedFrom).parents[0]);
      g.head = prev.id;
      return [`HEAD is now at ${prev.id} ${prev.msg}`];
    }],
    [6, "cat list.txt", (g) => find(g, g.head).snap ?? []],
    [7, "git switch main", (g) => {
      const was = find(g, g.head);
      g.head = "main";
      return [`Previous HEAD position was ${was.id} ${was.msg}`, "Switched to branch 'main'"];
    }],
  ]);
}

const items = ["milk", "eggs", "apples"];
const items2 = ["bread", "coffee", "tea"];

export default defineLesson({
  id: "history",
  title: "A chain of snapshots",
  summary: (
    <>
      Each commit is a full snapshot of your project with a message, an author and a pointer to the commit before it. Together
      they form a chain you can walk back through. The name <code>main</code> is just a sticky note on the newest one.
    </>
  ),
  bullets: [
    { icon: "loop", text: <>Edit, commit, repeat: the chain grows to the right</> },
    { icon: "eye", text: <>Click any commit to see what <code>list.txt</code> looked like then</> },
    { icon: "clock", text: <><code>HEAD~1</code> means "one commit before HEAD"</> },
  ],
  params: [
    { key: "a", label: "First item", options: items, initial: "milk" },
    { key: "b", label: "Second item", options: items2, initial: "bread" },
  ],
  codeLang: "sh",
  code: `echo "{{a}}" >> list.txt
git commit -am "Add {{a}}"
echo "{{b}}" >> list.txt
git commit -am "Add {{b}}"
git log --oneline
git switch --detach HEAD~1
cat list.txt
git switch main`,
  simulate: ({ params, t, running, input }) => {
    const r = play(start(), script(params), t, running);
    const g = r.state;
    const viewId = typeof input.view === "number" ? g.commits[input.view]?.id : undefined;
    return { ...r, view: viewId ?? headId(g) };
  },
  scene: ({ sim, setInput }) => {
    const g = sim.state;
    const last = g.commits[g.commits.length - 1];
    return {
      prims: [
        slab(-12, -12, 80, 42, "main branch", { sub: "older ← → newer" }),
        ...drawGraph(g, { origin: [0, 0, 0], focus: sim.view, onCommit: (id) => setInput("view", g.commits.findIndex((c) => c.id === id)) }),
        label(commitTop(g.commits[0]), "First commit", "It has no parent: the\nstart of the chain.", { dx: -14, dy: -26 }),
        ...(g.commits.length > 1 ? [label(commitTop(last), "Newest commit", "Its parent is the commit\nto its left.", { dx: 14, dy: -28 })] : []),
      ],
    };
  },
  thumb: (() => {
    const g = start();
    addCommit(g, "a");
    addCommit(g, "b");
    return { prims: drawGraph(g, { hideHead: true }) };
  })(),
  widget: ({ sim }) => {
    const c = find(sim.state, sim.view);
    return (
      <div className="snapshot">
        <div className="snap-head"><span>list.txt at</span><b>{c.id}</b><em>{c.msg}</em></div>
        <pre>{c.snap?.length ? c.snap.join("\n") : "(empty file)"}</pre>
      </div>
    );
  },
});
