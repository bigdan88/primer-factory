// Both ends use the destination tab's session storage. The fragment is just a nonce.
// Never accept a project via window messages, URL query strings or a remote fetch.
const prefix = "primer:sdk:1:";
const ttl = 60000;
export function stage(tab: Window, project: string) {
  const id = crypto.randomUUID();
  tab.sessionStorage.setItem(prefix + id, JSON.stringify({ project, expires: Date.now() + ttl }));
  return "#sdk=" + id;
}
export function consume(hash: string, storage: Storage) {
  if (!/^#sdk=[a-f0-9-]{36}$/.test(hash)) throw Error("Invalid SDK launch token.");
  const key = prefix + hash.slice(5);
  const raw = storage.getItem(key);
  storage.removeItem(key);
  if (!raw || raw.length > 1100000) throw Error("Missing SDK project.");
  const { expires, project } = JSON.parse(raw);
  if (
    !Number.isFinite(expires) ||
    expires <= Date.now() ||
    expires > Date.now() + ttl ||
    typeof project !== "string"
  )
    throw Error("Expired SDK project.");
  return project as string;
}
