import { random, metric, sampleDesign, type Batch, type Trial, type Progress } from "./studies.ts";
import { simulate } from "./solver.ts";

self.onmessage = ({ data: b }: MessageEvent<Batch>) => {
  const rand = random(b.seed);
  let trials: Trial[] = [],
    excluded = 0;
  for (let index = 0; index < b.count; index++) {
    const sample = sampleDesign(b.design, rand, b.distribution);
    const r = simulate(sample, b.cycles, b.startup),
      t = r.traces[b.target];
    const value = t ? metric(t, b.metric) : NaN;
    if (Number.isFinite(value) && !r.warnings.some((w) => w.includes("did not converge")))
      trials.push({ index, value, values: sample.parts.map((p) => p.v) });
    else excluded++;
    if (index === 0 || index % 5 === 4 || index === b.count - 1) {
      self.postMessage({ done: index + 1, trials, excluded } satisfies Progress);
      trials = [];
    }
  }
};
