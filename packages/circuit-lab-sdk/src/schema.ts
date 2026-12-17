import { z } from "zod";
import type { Circuit, Observations, Setup, Snippet, Rejected } from "./types.ts";

const text = z
  .string()
  .min(1)
  .max(128)
  .regex(/^[^\s\x00-\x1f\x7f](?:[^\x00-\x1f\x7f]*[^\s\x00-\x1f\x7f])?$/);
const ref = z.string().regex(/^[A-Za-z][A-Za-z0-9_-]{0,31}$/);
const net = text.max(64);
const key = text.regex(/^(?!__proto__$|constructor$|prototype$).+$/);
const title = text.max(96);
const connector = z.strictObject({
  type: z.enum(["header", "boxed", "terminal", "socket", "wire"]),
  columns: z.int().min(2).max(20),
  rows: z.union([z.literal(1), z.literal(2)]),
  pitch: z.number(),
});
const part = z.strictObject({ ref, kind: text, value: z.number(), unit: text, partNumber: text.optional() });
const element = part.extend({
  model: text.optional(),
  hz: z.number().min(0.01).max(1e9).optional(),
  connector: connector.optional(),
  pins: z.record(key, net.nullable()),
});
const probe = z.union([net, z.strictObject({ plus: net, minus: net }), z.strictObject({ ref, pin: text })]);
const bench = {
  reference: net,
  probes: z.strictObject({ A: probe, B: probe }),
  fixtures: z.array(element).max(48).optional(),
};
const identity = { snippetId: text, revision: text };
const at = z.strictObject({ x: z.number().min(0).max(1), y: z.number().min(0).max(1) });
export const schemas = {
  circuit: z.strictObject({
    version: z.literal(1),
    title,
    parts: z.array(element).min(1).max(48),
    ...bench,
  }) satisfies z.ZodType<Circuit>,
  source: z.strictObject({
    source: z.strictObject({
      ...identity,
      title,
      sheet: text.optional(),
      image: z.string().max(512).optional(),
    }),
    parts: z.array(part).min(1).max(48),
  }) satisfies z.ZodType<Snippet>,
  setup: z.strictObject({
    ...identity,
    ...bench,
    models: z.record(
      ref,
      z.strictObject({ kind: text, model: text, pinMap: z.record(key, text), connector: connector.optional() }),
    ),
  }) satisfies z.ZodType<Setup>,
  observations: z.strictObject({
    schema: z.literal("snippet.observations/v1"),
    ...identity,
    nets: z
      .array(
        z.strictObject({
          id: text,
          label: net.nullable(),
          evidence: z.enum(["visible_path", "junction", "label", "return_symbol", "ambiguous"]),
          at,
        }),
      )
      .max(256),
    pins: z
      .array(
        z.strictObject({
          ref,
          pin: text,
          netId: text.nullable(),
          at,
          basis: z.enum(["visible", "library_match", "uncertain", "off_crop", "no_connect"]),
        }),
      )
      .max(1920),
    ports: z
      .array(
        z.strictObject({
          netId: text,
          role: z.enum(["input", "output", "reference", "supply", "unknown"]),
          basis: z.enum(["explicit", "inferred", "uncertain"]),
          at,
        }),
      )
      .max(256),
    questions: z
      .array(
        z.strictObject({
          subject: text,
          reason: z.enum([
            "crop_boundary",
            "crossing",
            "pin_mapping",
            "value_conflict",
            "unmatched_part",
            "other",
          ]),
          at,
          question: text,
        }),
      )
      .max(128),
  }) satisfies z.ZodType<Observations>,
};
export function invalid(error: z.ZodError, root: string): Rejected {
  return {
    status: "invalid",
    issues: error.issues
      .slice(0, 20)
      .map((i) => ({ code: "schema", path: [root, ...i.path].join("."), message: i.message })),
  };
}
