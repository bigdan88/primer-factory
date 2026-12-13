import { Windings, Sequence } from "./StepperGuide";
import type { Leads } from "./wiring";
import { BrushAssembly, Cage, StepRotor } from "./Rotors";
import { orange, aqua, blue } from "@primer/kit/src/Experiment";
import type { Kind } from "./machines";
const ink = "#19293e",
  colors = [orange, aqua, blue];
const rows = (n: number) => Array.from({ length: n }, (_, i) => i);
export function Motor({
  kind,
  poles = 2,
  turn,
  values,
  field,
  caption,
  scale,
  leads,
}: {
  kind: Kind;
  poles?: number;
  turn: number;
  values: number[];
  field?: number;
  caption: string;
  leads?: Leads;
  scale?: { phase: number; division: number; reverse: boolean };
}) {
  const pairs = poles / 2,
    sectors = poles,
    span = 360 / sectors;
  const brush = kind === "Brushed DC",
    cage = kind === "AC induction",
    hybrid = kind === "Hybrid stepper",
    step = hybrid || kind === "PM stepper";
  const labels = brush ? ["Bus", "Coil"] : ["A", "B", "C"];
  const toothWidth = step ? 40 : pairs === 1 ? 50 : 31;
  const annotation = brush
    ? [
        [510, 105, 69, "Stator", "Fixed magnets"],
        [437, 151, 190, "Brush", "Sliding contact"],
        [444, 203, 310, "Commutator", "Split copper ring"],
      ]
    : [
        [548, 140, 69, "Stator", step ? "Two-phase coils" : "Fixed copper coils"],
        [
          499,
          221,
          190,
          cage ? "Cage rotor" : hybrid ? "Toothed rotor" : step ? "Magnet ring" : "Rotor",
          cage
            ? "Shorted bars"
            : hybrid
              ? "50 teeth per stack"
              : step
                ? "24 magnetic poles"
                : poles + " magnetic poles",
        ],
        [565, 270, 310, "Housing", "Stationary shell"],
      ];
  return (
    <svg
      viewBox="0 0 860 380"
      role="img"
      aria-label={kind + " motor cutaway with live winding currents"}
      fill="none"
      stroke={ink}
      strokeLinejoin="round"
      strokeLinecap="round"
      strokeWidth="2"
    >
      {leads ? (
        <Windings n={leads} values={values} caption={caption} />
      ) : (
        <g transform="translate(28 91)">
          <text fill="var(--ink)" fontSize="14" fontWeight="700" letterSpacing="1.4">
            {brush ? "BRUSH CURRENT" : "PHASE CURRENT"}
          </text>
          {labels.slice(0, values.length).map((name, i) => (
            <g key={name} transform={`translate(0 ${20 + i * 52})`}>
              <path d={`M142 18 H165 Q178 18 197 ${35 - i * 18} L242 18`} strokeWidth="7" />
              <path d={`M142 18 H165 Q178 18 197 ${35 - i * 18} L242 18`} stroke={colors[i]} strokeWidth="3.6" />
              <rect width="150" height="39" rx="7" fill={ink} />
              <rect x="6" y="6" width={brush ? 48 : 27} height="27" rx="4" fill={colors[i]} stroke="none" />
              <text
                x={brush ? 30 : 19.5}
                y="25"
                textAnchor="middle"
                fill={ink}
                fontWeight="800"
                fontSize={brush ? 14 : 17}
              >
                {name}
              </text>
              <text
                x="136"
                y="25"
                fill={Math.abs(values[i]) < 0.005 ? "#a7b6cc" : colors[i]}
                textAnchor="end"
                fontWeight="600"
                fontSize="17"
              >
                {Math.abs(values[i]) < 0.005 ? "Idle" : (values[i] > 0 ? "+" : "") + values[i].toFixed(2) + " A"}
              </text>
            </g>
          ))}
          <text y="201" fill="var(--ink-2)" fontSize="14">
            {caption}
          </text>
        </g>
      )}
      <g transform="translate(425 188)">
        <circle r="179" stroke="var(--ink-2)" strokeWidth=".9" strokeDasharray="5 6" opacity=".5" />
        <circle cy="7" r="166" fill={ink} opacity=".16" />
        <circle r="166" fill="#4e7c84" strokeWidth="3" />
        <circle r="159" fill="#9dd6ca" />
        <circle r="151" fill="#617884" />
        {rows(12).map((i) => (
          <g key={i} transform={`rotate(${i * 30 + 15})`}>
            <circle cy="-155" r="5" fill="#f6ead2" strokeWidth="1.4" />
            <path d="M-2-157l4 4" strokeWidth="1.4" />
          </g>
        ))}
        <circle r="143" fill="#354959" />
        <circle r="111" fill="#e6e4cf" />
        {brush ? (
          <BrushAssembly rotation={turn * 360} positive={values[1] > 0} running={values[0] > 0} />
        ) : (
          <>
            {rows(step ? 8 : 6 * pairs).map((i) => {
              const axis = step
                ? hybrid
                  ? 45 * i
                  : [0, 37.5, 105, 142.5, 180, 217.5, 285, 322.5][i]
                : (i * 60) / pairs;
              const j = step ? i % 2 : (i * 2) % 3,
                amp = values[j] * ((step ? Math.floor(i / 2) : i) % 2 ? -1 : 1);
              return (
                <g key={i} transform={`rotate(${axis})`}>
                  <path
                    d={`M98 -${toothWidth * 0.56}h10v${toothWidth * 0.24}h37v${toothWidth * 0.64}h-37v${toothWidth * 0.24}H98Z`}
                    fill="#a5b3b3"
                  />
                  {hybrid &&
                    rows(3).map((k) => (
                      <rect key={k} x="94" y={-15 + 12 * k} width="6" height="6" fill="#bbcacd" strokeWidth="1" />
                    ))}
                  {rows(5).map((k) => (
                    <g key={k}>
                      <rect
                        x={109 + 6.4 * k}
                        y={-toothWidth / 2}
                        rx="3"
                        width="7.2"
                        height={toothWidth}
                        fill={Math.abs(amp) > 0.01 ? "#f58c50" : "#aa7359"}
                        strokeWidth="1.3"
                      />
                      <path
                        d={`M${112 + 6.4 * k} ${4 - toothWidth / 2}v${toothWidth * 0.19}`}
                        stroke="#ffcf8e"
                        strokeWidth="2"
                      />
                    </g>
                  ))}
                  <g transform={`translate(125 0) rotate(${-axis})`}>
                    <circle r="11" fill={amp === 0 ? "#d5dbd9" : colors[j]} strokeWidth="1.7" />
                    <text y="4" fill={ink} textAnchor="middle" fontSize="11" fontWeight="800">
                      {labels[j]}
                      {Math.abs(amp) < 0.01 ? "" : amp > 0 ? "+" : "−"}
                    </text>
                  </g>
                </g>
              );
            })}
            <circle r="95" fill="#d2eae0" />
            <circle r="88" fill="#2e4256" strokeWidth="3" />
            <g transform={`rotate(${turn * 360})`}>
              {cage ? (
                <Cage />
              ) : step ? (
                <StepRotor hybrid={hybrid} />
              ) : (
                rows(sectors).map((i) => (
                  <g key={i} transform={`rotate(${span * i - span / 2})`}>
                    <path
                      d={`M0 0L84 0A84 84 0 0 1 ${84 * Math.cos((span * Math.PI) / 180)} ${84 * Math.sin((span * Math.PI) / 180)}Z`}
                      fill={i % 2 ? "#56b4c7" : "#ff7143"}
                      strokeWidth="3"
                    />
                    <g transform={`rotate(${span / 2}) translate(59 0) rotate(${-turn * 360 - span * i})`}>
                      <text textAnchor="middle" y="7" fill={ink} fontSize="21" fontWeight="800">
                        {i % 2 ? "S" : "N"}
                      </text>
                    </g>
                  </g>
                ))
              )}
              <circle r="38" fill="#d4ded6" strokeWidth="3" />
              <circle r="28" fill="#8296a4" />
              <circle r="20" fill="#f2eddb" />
              <path d="M12-4h9v8h-9Z" fill="#3b5063" />
            </g>
          </>
        )}
        {field !== undefined &&
          rows(pairs).map((i) => (
            <g key={i} transform={`rotate(${(field + 360 * i) / pairs})`}>
              <path d="M31 0H94" strokeWidth="6" stroke={ink} />
              <path d="M31 0H96" stroke="#ffe35a" strokeWidth="3" />
              <path d="M96 0L80-7V7Z" fill="#ffe35a" />
            </g>
          ))}
      </g>
      {leads ? (
        <Sequence n={leads} values={values} reverse={!!scale?.reverse} division={scale?.division ?? 1} />
      ) : (
        <g fill="var(--ink)" fontSize="15">
          {annotation.slice(0, scale ? 2 : 3).map(([x, y, level, label, desc]) => (
            <g key={label}>
              <path d={`M${x} ${y} L640 ${level}h18`} fill="none" stroke="var(--ink-2)" strokeWidth="1.5" />
              <circle cx={x} cy={y} r="4" fill="#ff8248" strokeWidth="1.4" />
              <text x="670" y={+level + 4} fontWeight="700">
                {label}
              </text>
              <text x="670" y={+level + 24} fontSize="13" fill="var(--ink-2)">
                {desc}
              </text>
            </g>
          ))}
        </g>
      )}
      {scale && (
        <g transform="translate(641 277)" stroke="var(--ink)" strokeWidth="1.4" fill="var(--ink)">
          <text fontSize="14" fontWeight="700">
            Command · full steps
          </text>
          <path d="M0 34H184" />
          {rows(4 * scale.division + 1).map((i) => (
            <path key={i} d={`M${(i * 46) / scale.division} 34v${i % scale.division === 0 ? 13 : 6}`} />
          ))}
          {rows(5).map((i) => (
            <text key={i} x={46 * i} textAnchor="middle" y="64" fontSize="13">
              {scale.reverse ? i - 4 : i}
            </text>
          ))}
          <path
            transform={`translate(${(scale.reverse ? 184 : 0) + ((scale.reverse ? -1 : 1) * 46 * scale.phase) / scale.division} 32)`}
            d="M0 0L-6 -14H6Z"
            fill="#ff8455"
          />
        </g>
      )}
    </svg>
  );
}
