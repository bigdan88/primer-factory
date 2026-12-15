import { useState } from "react";
import { Icon } from "./Icon";
import { reviews } from "./reviews";
import { labStorage } from "./presentation";

export function useChecks(id: string, lessons: string[]) {
  const key = id + ":checks-v1";
  const [passed, set] = useState<string[]>(() => {
    try {
      const data = JSON.parse(labStorage.getItem(key) ?? "[]");
      if (Array.isArray(data)) return lessons.filter((id) => data.includes(id));
    } catch {}
    return [];
  });
  function save(ids: string[]) {
    set(ids);
    try {
      labStorage.setItem(key, JSON.stringify(ids));
    } catch {}
  }
  return {
    passed,
    reset: () => save([]),
    pass: (id: string) => {
      if (!passed.includes(id)) save([...passed, id]);
    },
  };
}

export function Checkpoint({
  id,
  idx,
  steps,
  checks,
  next,
}: {
  id: string;
  idx: number;
  steps: string[];
  checks: ReturnType<typeof useChecks>;
  next: (index: number) => void;
}) {
  const [selected, pick] = useState<number>();
  const [askAgain, ask] = useState(false);
  const [question, correct, other, last, explain] = reviews[id];
  const answers = [other, last];
  const answer = (idx * 2 + 1) % 3;
  answers.splice(answer, 0, correct);
  const solved = selected === answer || (!askAgain && checks.passed.includes(id));
  const remaining = Array.from({ length: steps.length }, (_, i) => (idx + i + 1) % steps.length).find(
    (i) => !checks.passed.includes(steps[i]),
  );
  return (
    <div className="primer-check">
      <div className="check-head">
        <span>{solved ? "Correct" : "Predict the result"}</span>
        <span>
          {checks.passed.length} / {steps.length} checked
        </span>
      </div>
      <div className="check-path" aria-hidden>
        {steps.map((l, i) => (
          <i key={l} data-here={idx === i} data-solved={checks.passed.includes(l)} />
        ))}
      </div>
      <h3>{question}</h3>
      <div className="check-choices">
        {answers.map((value, i) => (
          <button
            key={i}
            disabled={solved}
            data-feedback={solved && i === answer ? "ok" : !solved && i === selected ? "miss" : undefined}
            onClick={() => {
              pick(i);
              if (i === answer) checks.pass(id);
            }}
          >
            <b>{solved && i === answer ? <Icon name="check" size={14} /> : String.fromCharCode(65 + i)}</b>
            {value}
          </button>
        ))}
      </div>
      <p role="status">
        {solved
          ? explain
          : selected !== undefined
            ? "Try another answer. You can run the lesson while this card is open."
            : ""}
      </p>
      {solved && (
        <div className="check-next">
          <button
            onClick={() => {
              pick(undefined);
              ask(true);
            }}
          >
            Try again
          </button>
          {remaining !== undefined ? (
            <button onClick={() => next(remaining)}>Next check →</button>
          ) : (
            <strong>All checks complete ✓</strong>
          )}
        </div>
      )}
    </div>
  );
}
