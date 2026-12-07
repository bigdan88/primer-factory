import { definePrimer } from "@primer/kit";
import "./extra.css";
import areas from "./lessons/01-three-areas";
import history from "./lessons/02-history";
import branch from "./lessons/03-branch";
import merge from "./lessons/04-merge";
import undo from "./lessons/05-undo";
import remote from "./lessons/06-remote";

/** Brand mark: a branch splitting off and joining back. */
const Logo = (
  <svg viewBox="0 0 64 40" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round">
    <path d="M8 28h48M18 28c6 0 6-16 14-16s8 16 14 16" />
    <circle cx="10" cy="28" r="5" fill="currentColor" />
    <circle cx="32" cy="12" r="5" fill="var(--accent)" stroke="none" />
    <circle cx="54" cy="28" r="5" fill="currentColor" />
  </svg>
);

const cheats: [string, string][] = [
  ["git init", "Start tracking this folder"],
  ["git status", "What changed, and what's staged?"],
  ["git add <file>", "Stage a change for the next commit"],
  ["git commit -m \"…\"", "Save a snapshot of what's staged"],
  ["git log --oneline", "List the history"],
  ["git switch -c <name>", "Create a branch and move onto it"],
  ["git switch <name>", "Move to an existing branch"],
  ["git merge <name>", "Bring a branch's work into this one"],
  ["git reset HEAD~1", "Undo the last commit, keep the changes"],
  ["git push / pull", "Share commits with a remote"],
];

export const primer = definePrimer({
  id: "learn-git",
  title: "Learn Git",
  tagline: ["Track", "Branch", "Share"],
  track: "Basics",
  logo: Logo,
  lessons: [areas, history, branch, merge, undo, remote],
  tabs: [
    {
      label: "Cheat sheet",
      content: (
        <table className="ref-table">
          <tbody>{cheats.map(([a, b]) => <tr key={a}><td>{a}</td><td>{b}</td></tr>)}</tbody>
        </table>
      ),
    },
  ],
  glossary: [
    { term: "Repository", def: "A folder Git tracks, plus its hidden .git directory that stores every snapshot." },
    { term: "Commit", def: "A saved snapshot of the whole project, with a message and a link to its parent." },
    { term: "Hash", def: "The commit's ID, like a1b2c3d: a fingerprint of its contents and history." },
    { term: "Staging area", def: "Also called the index: the changes chosen for the next commit." },
    { term: "Branch", def: "A movable name that points at a commit. It moves forward when you commit." },
    { term: "HEAD", def: "Where you are now: usually a branch, sometimes a bare commit (detached)." },
    { term: "Merge", def: "Combining two lines of history. May create a commit with two parents." },
    { term: "Fast-forward", def: "A merge where the branch name just slides forward. No new commit." },
    { term: "Remote", def: "Another copy of the repository, usually on a shared server. The default name is origin." },
    { term: "Rebase", def: "Replaying your commits on top of another commit, giving them new hashes." },
  ],
});
