import { checked, prepare, stop } from "./compile.ts";
import { schemas, invalid } from "./schema.ts";
import type { Issue, Preparation } from "./types.ts";

export function fromObservations(source: unknown, observations: unknown, setup: unknown): Preparation {
  return checked(() => {
    const s = schemas.source.safeParse(source);
    if (!s.success) return invalid(s.error, "source");
    const o = schemas.observations.safeParse(observations);
    if (!o.success) return invalid(o.error, "observations");
    const b = schemas.setup.safeParse(setup);
    if (!b.success) return invalid(b.error, "setup");
    const meta = s.data.source,
      obs = o.data;
    if (meta.revision !== obs.revision || meta.snippetId !== obs.snippetId)
      stop("needs_review", "stale", "observations", "Re-extract this snippet at the current revision.");
    const issues: Issue[] = obs.questions.map((q) => ({
      path: q.subject,
      code: q.reason,
      message: q.question,
      at: q.at,
    }));
    const nets = new Map<string, string>(),
      labels = new Set<string>();
    for (const n of obs.nets) {
      if (nets.has(n.id)) stop("invalid", "duplicate_net", "nets", "Repeated net ID " + n.id + ".");
      const name = n.label ?? n.id;
      if (labels.has(name))
        issues.push({
          code: "label_collision",
          path: n.id,
          message: "Confirm scope before merging nets named " + name + ".",
          at: n.at,
        });
      if (n.evidence === "ambiguous")
        issues.push({
          code: "ambiguous",
          path: n.id,
          message: "Check the wire path for " + name + ".",
          at: n.at,
        });
      nets.set(n.id, name);
      labels.add(name);
    }
    for (const p of obs.ports) {
      if (!nets.has(p.netId)) stop("invalid", "unknown_net", "ports", "Unknown port net " + p.netId + ".");
      if (
        p.basis === "uncertain" ||
        p.role === "unknown" ||
        (p.role === "reference" && p.basis === "explicit" && nets.get(p.netId) !== b.data.reference)
      )
        issues.push({
          code: "port",
          path: p.netId,
          message: "Confirm the role and reference for " + nets.get(p.netId) + ".",
          at: p.at,
        });
    }
    const { snippetId, revision, models, ...bench } = b.data;
    if (meta.revision !== revision || meta.snippetId !== snippetId)
      stop("needs_review", "stale", "setup", "Approve the test setup for the current snippet and revision.");
    const ids = new Set(s.data.parts.map((p) => p.ref));
    for (const ref of Object.keys(models))
      if (!ids.has(ref)) stop("invalid", "model_ref", ref, "No such source part.");
    const used = new Set<string>();
    const seen = new Set<string>();
    for (const p of obs.pins) {
      const path = p.ref + "." + p.pin;
      if (seen.has(path)) stop("invalid", "duplicate_pin", path, "Duplicate physical pin assignment.");
      seen.add(path);
      if (!ids.has(p.ref)) stop("needs_review", "unknown_ref", path, "Part missing from the source table.");
      if (p.netId !== null) {
        if (!nets.has(p.netId)) stop("invalid", "unknown_net", path, "Unknown local net " + p.netId + ".");
        used.add(p.netId);
      }
      if (p.basis === "no_connect" && p.netId !== null)
        stop("invalid", "no_connect", path, "No-connect marker conflicts with a wire.");
      if (
        (p.basis === "uncertain" || p.basis === "off_crop" || (!p.netId && p.basis !== "no_connect")) &&
        !issues.some((i) => i.path === path)
      )
        issues.push({
          path,
          code: "uncertain_pin",
          message: "Confirm the connection at " + path + ".",
          at: p.at,
        });
    }
    if (issues.length) return { status: "needs_review", issues };
    const parts = s.data.parts.map((p) => {
      if (!Object.hasOwn(models, p.ref))
        stop("needs_review", "mapping", p.ref, "Approve a model and physical pin map for " + p.ref + ".");
      const { kind, pinMap, model, connector } = models[p.ref];
      const pins: Record<string, string | null> = Object.create(null);
      for (const item of obs.pins.filter((x) => x.ref === p.ref)) {
        if (!Object.hasOwn(pinMap, item.pin))
          stop("needs_review", "pin_map", p.ref + "." + item.pin, "Missing approved physical pin mapping.");
        const pin = pinMap[item.pin];
        if (Object.hasOwn(pins, pin))
          stop("invalid", "pin_map", p.ref, "Multiple physical pins map to " + pin + ".");
        pins[pin] = item.netId === null ? null : nets.get(item.netId)!;
      }
      for (const key of Object.keys(pinMap))
        if (!seen.has(p.ref + "." + key))
          stop("needs_review", "missing_pin", p.ref + "." + key, "Missing pin in the observations.");
      return { ...p, kind, model, ...(connector ? { connector } : {}), pins };
    });
    for (const id of nets.keys())
      if (!used.has(id)) stop("needs_review", "unused_net", id, "No source pins were identified on this net.");
    return prepare({ version: 1, title: meta.title, parts, ...bench });
  });
}
