/** Public types. The SDK owns all conversion to lab file coordinates and pin indices. */
export type Endpoint = string | { plus: string; minus: string } | { ref: string; pin: string };
export type Connector = {
  type: "header" | "socket" | "wire" | "boxed" | "terminal";
  columns: number;
  rows: 1 | 2;
  pitch: number;
};
export type ElementSpec = {
  ref: string;
  kind: string;
  value: number;
  unit: string;
  hz?: number;
  partNumber?: string;
  /** Explicit "generic" or an exact ID returned by listComponents(). */
  model?: string;
  connector?: Connector;
  pins: Record<string, string | null>;
};
export type Bench = { reference: string; probes: { A: Endpoint; B: Endpoint }; fixtures?: ElementSpec[] };
export type Circuit = Bench & { version: 1; title: string; parts: ElementSpec[] };
export type Snippet = {
  source: { snippetId: string; revision: string; title: string; sheet?: string; image?: string };
  parts: { ref: string; kind: string; value: number; unit: string; partNumber?: string }[];
};
export type Setup = Bench & {
  snippetId: string;
  revision: string;
  models: Record<
    string,
    { kind: string; model: string; pinMap: Record<string, string>; connector?: Connector }
  >;
};
export type Point = { x: number; y: number };
export type Observations = {
  schema: "snippet.observations/v1";
  snippetId: string;
  revision: string;
  nets: {
    id: string;
    label: string | null;
    evidence: "visible_path" | "junction" | "label" | "return_symbol" | "ambiguous";
    at: Point;
  }[];
  pins: {
    ref: string;
    pin: string;
    netId: string | null;
    at: Point;
    basis: "visible" | "library_match" | "uncertain" | "off_crop" | "no_connect";
  }[];
  ports: {
    netId: string;
    role: "input" | "output" | "reference" | "supply" | "unknown";
    basis: "explicit" | "inferred" | "uncertain";
    at: Point;
  }[];
  questions: {
    subject: string;
    reason: "crop_boundary" | "crossing" | "pin_mapping" | "value_conflict" | "unmatched_part" | "other";
    at: Point;
    question: string;
  }[];
};
export type Issue = { code: string; path: string; message: string; at?: Point };
export type Rejected = { status: "invalid" | "needs_review" | "unsupported"; issues: Issue[] };
export type Ready = {
  status: "ready";
  circuit: Circuit;
  projectJSON: string;
  warnings: string[];
  fixtureRefs: string[];
};
export type Preparation = Ready | Rejected;
export type Trace = { unit: "A" | "V"; samples: number[]; min: number; max: number; mean: number; rms: number };
export type Simulation =
  | { status: "ok"; startTime: number; dt: number; A: Trace; B: Trace; warnings: string[] }
  | { status: "failed"; issues: Issue[] };
export type Launch = { status: "opened" } | { status: "blocked"; message: string };
export type Component = {
  kind: string;
  name: string;
  pins: string[];
  unit: string;
  units: string[];
  min: number;
  max: number;
  description: string;
  requiresHz: boolean;
  profiles: {
    id: string;
    maker: string;
    mode: "part" | "equivalent" | "mirror";
    stated: string[];
    housing: string;
    value?: number;
    summary: string;
    note: string;
    source: string;
    values: Record<string, number>;
  }[];
};
