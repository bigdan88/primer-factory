import { createContext, useContext } from "react";
// Only the moving cursor subscribes to animation frames. Reuse the plotted polylines.
export const FlowTime = createContext<number | undefined>(undefined);
export const FreezeTime = createContext<(t?: number) => void>(() => {});
export function FlowCursor() {
  const pos = useContext(FlowTime);
  if (pos === undefined) return null;
  return (
    <g className="flow-cursor" pointerEvents="none">
      <path d={"M" + 900 * pos + " 0v160"} stroke="#ffde89" strokeWidth="1.6" vectorEffect="non-scaling-stroke" />
      <path d={"M" + 900 * pos + " 10l-6 -10h12Z"} fill="#ffde89" />
    </g>
  );
}
