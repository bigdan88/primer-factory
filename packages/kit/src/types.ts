import type { ComponentType, ReactNode } from "react";
import type { Scene } from "./iso";
import type { ScopeProps } from "./Scope";

/** A value the learner can change: from the code (click a token), the scene, or a control. */
export interface Param {
  key: string;
  label: string;
  /** discrete values, cycled by clicking the code token */
  options?: (number | string)[];
  /** continuous slider */
  range?: { min: number; max: number; step?: number };
  initial: number | string;
  /** how the value is printed inside the code */
  format?: (v: number | string) => string;
  /** Optional display units for controls when the code needs a raw number. */
  display?: (v: number|string) => string;
  /** show as a control in the Overview tab */
  control?: boolean;
  visible?: (params:Params)=>boolean;
}

export type Params = Record<string, number | string>;

/** Ephemeral input from the scene, e.g. a button being held down. */
export type Input = Record<string, number | boolean>;

export interface SimArgs {
  params: Params;
  input: Input;
  /** ms since the learner pressed Run; 0 while stopped */
  t: number;
  running: boolean;
}

export interface SimResult {
  commands?:{labels:string[];stepMs:number;index:number};
  /** lines shown in the console under the code, newest last */
  console?: string[];
  /** a one-line live readout, e.g. "pin 13 → HIGH" */
  status?: string;
  /** 0-based line of the code to highlight as "running now" */
  activeLine?: number;
  [k: string]: unknown;
}

export interface SceneArgs<S extends SimResult = SimResult> extends SimArgs {
  sim: S;
  setInput: (k: string, v: number | boolean) => void;
  setParam: (k: string, v: number | string) => void;
  cycle: (k: string) => void;
}

export interface Bullet {
  icon: IconName;
  text: ReactNode;
}

export interface Tab {
  label: string;
  content: ReactNode | ((a: SceneArgs) => ReactNode);
}

export interface Lesson<S extends SimResult = SimResult> {
  /** Lessons in a group edit one shared set of parameters. */
  paramGroup?: string;
  id: string;
  title: string;
  summary: ReactNode;
  bullets?: Bullet[];
  params?: Param[];
  /** code shown in "Try it yourself"; {{key}} is replaced by an editable param token */
  code: string;
  codeLang?: "c" | "js" | "sh";
  simulate?: (a: SimArgs) => S;
  scene: (a: SceneArgs<S>) => Scene;
  /** small scene drawn on the lesson card */
  thumb: Scene;
  tabs?: Tab[];
  /** extra widget under the overview bullets (charts, meters…) */
  widget?: (a: SceneArgs<S>) => ReactNode;
  /** live oscilloscope drawn over the stage: waveforms at the scene's test points */
  scope?: (a: SceneArgs<S>) => ScopeProps;
}

export interface PrimerStageProps extends SceneArgs {
  lesson: Lesson<any>;
  settings: { labels: boolean; grid: boolean; turntable: boolean; reduceMotion: boolean; dark: boolean; scope?:boolean };
  focus: { at: [number,number,number]; n: number; text: string } | null;
  groups: Record<string,Params>;
  go: (id:string)=>void;
  run: ()=>void;
  toggleScope: ()=>void;
  toggleLabels: ()=>void;
  fallback: ()=>ReactNode;
}

export interface Primer {
  instrument?:(lesson:string,args:SceneArgs)=>{name:string;reading:string;next?:number;previous?:number;level?:number};
  stage?: ComponentType<PrimerStageProps>;
  stageLabels?: (lesson:Lesson<any>,params:Params,groups:Record<string,Params>)=>import("./iso").Label[];
  groups?: Record<string,Params>;
  id: string;
  title: string;
  tagline?: string[];
  /** name of the track shown on the progress card */
  track: string;
  logo: ReactNode;
  lessons: Lesson<any>[];
  /** tabs shown on every lesson, after the lesson's own tabs */
  tabs?: Tab[];
  glossary?: { term: string; def: string }[];
  credit?: { label: string; href: string };
  /** floor grid cell size in world units (default 10) */
  grid?: number;
}

export type IconName =
  | "chip" | "bulb" | "gear" | "plug" | "bolt" | "clock" | "resistor" | "pin"
  | "hand" | "knob" | "wave" | "terminal" | "book" | "home" | "play" | "spark" | "loop" | "eye";

export function definePrimer(p: Primer): Primer {
  return p;
}

export function defineLesson<S extends SimResult>(l: Lesson<S>): Lesson<S> {
  return l;
}
