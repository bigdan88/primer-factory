#!/usr/bin/env node
/**
 * Test Station bridge: lets the browser talk SCPI to LAN instruments.
 *
 * A web page can't open a raw TCP socket, so this tiny server does it. It listens on
 * 127.0.0.1 only, keeps one socket per instrument, and runs one command at a time on each.
 *
 *   npm run bridge -w apps/test-station
 *   node apps/test-station/scripts/bridge.mjs --port 8765 --allow https://my-station.example.com
 *
 * Safety: this can switch power supplies and AC mains, so it only answers pages from the
 * origins it allows (localhost and the Test Station site by default, more with --allow), and
 * only talks to instruments on private addresses (10.x, 172.16–31.x, 192.168.x, 127.x;
 * add hostnames with --hosts name1,name2).
 *
 *   POST /scpi  {"host":"192.168.1.50","port":5555,"cmd":":MEAS:VOLT? CH1","query":true,"timeout":3000}
 *            →  {"reply":"5.0012"}
 *   GET  /ping  →  {"ok":true}
 *
 * No dependencies: Node 18 or later.
 */
import { createServer } from "node:http";
import { Socket } from "node:net";

const arg = (name, fallback) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : fallback; };
const PORT = parseInt(arg("--port", "8765"), 10);
const ALLOW = ["https://test-station-seven.vercel.app", ...(arg("--allow", "") || "").split(",").filter(Boolean)];
const HOSTS = (arg("--hosts", "") || "").split(",").filter(Boolean);
const okOrigin = (o) => !o || /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(o) || ALLOW.includes(o);
const okHost = (h) => HOSTS.includes(h) || /^(10\.\d+|172\.(1[6-9]|2\d|3[01])|192\.168|127\.\d+)\.\d+\.\d+$/.test(h);

/** One connection per instrument, with a queue so commands never interleave. */
const links = new Map();
function link(host, port) {
  const key = `${host}:${port}`;
  let l = links.get(key);
  if (l && !l.dead) return l;
  const sock = new Socket();
  l = { sock, buf: "", dead: false, queue: Promise.resolve(), waiter: null, ready: null };
  l.ready = new Promise((res, rej) => {
    sock.setTimeout(4000, () => { sock.destroy(new Error(`no answer from ${key}`)); });
    sock.connect(port, host, () => { sock.setTimeout(0); res(); });
    sock.once("error", rej);
  });
  sock.on("data", (d) => { l.buf += d.toString("latin1"); l.waiter?.(); });
  sock.on("error", () => { l.dead = true; });
  sock.on("close", () => { l.dead = true; links.delete(key); });
  links.set(key, l);
  return l;
}
function send(host, port, cmd, query, timeout) {
  const l = link(host, port);
  const job = l.queue.then(async () => {
    await l.ready;
    l.buf = "";
    l.sock.write(cmd.replace(/\n*$/, "\n"));
    if (!query) return "";
    return await new Promise((res, rej) => {
      const t = setTimeout(() => { l.waiter = null; rej(new Error(`timeout waiting for ${host}:${port} to answer "${cmd}"`)); }, timeout);
      const check = () => {
        const k = l.buf.indexOf("\n");
        if (k < 0) return;
        clearTimeout(t); l.waiter = null;
        const line = l.buf.slice(0, k).replace(/\r$/, "");
        l.buf = l.buf.slice(k + 1);
        res(line);
      };
      l.waiter = check;
      check();
    });
  });
  l.queue = job.catch(() => {});
  return job;
}

createServer((req, res) => {
  const origin = req.headers.origin;
  const head = { "Content-Type": "application/json", Vary: "Origin" };
  if (origin && okOrigin(origin)) Object.assign(head, {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Allow-Private-Network": "true",
  });
  const reply = (code, body) => { res.writeHead(code, head); res.end(JSON.stringify(body)); };
  if (!okOrigin(origin)) return reply(403, { error: `origin ${origin} not allowed; start the bridge with --allow ${origin}` });
  if (req.method === "OPTIONS") return reply(204, {});
  if (req.method === "GET" && req.url === "/ping") return reply(200, { ok: true, instruments: [...links.keys()] });
  if (req.method !== "POST" || req.url !== "/scpi") return reply(404, { error: "POST /scpi or GET /ping" });
  let body = "";
  req.on("data", (d) => { body += d; if (body.length > 10000) req.destroy(); });
  req.on("end", async () => {
    try {
      const { host, port, cmd, query, timeout } = JSON.parse(body);
      if (typeof host !== "string" || !okHost(host)) return reply(400, { error: `host ${host} isn't a private address; add it with --hosts` });
      if (!Number.isInteger(port) || typeof cmd !== "string" || !cmd.trim()) return reply(400, { error: "need host, port and cmd" });
      const r = await send(host, port, cmd, !!query, Math.min(Number(timeout) || 3000, 30000));
      console.log(`${host}:${port}  ${cmd}${query ? `  →  ${r}` : ""}`);
      reply(200, { reply: r });
    } catch (e) {
      console.log(`error: ${e.message}`);
      reply(502, { error: e.message });
    }
  });
}).listen(PORT, "127.0.0.1", () => {
  console.log(`Test Station bridge on http://localhost:${PORT}`);
  console.log(`Pages allowed: localhost, ${ALLOW.join(", ")}`);
  console.log("Instruments: private addresses" + (HOSTS.length ? ` and ${HOSTS.join(", ")}` : ""));
});
