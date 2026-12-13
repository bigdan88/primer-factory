const ink = "#19293e",
  north = "#ff8455",
  south = "#62bed1";
const rows = (n: number) => Array.from({ length: n }, (_, i) => i);
export function BrushAssembly({
  rotation,
  positive,
  running,
}: {
  rotation: number;
  positive: boolean;
  running: boolean;
}) {
  return (
    <>
      {[0, 180].map((a, i) => (
        <g key={a} transform={`rotate(${a})`}>
          <path d="M95 -94 A134 134 0 0 1 95 94 L68 68 A96 96 0 0 0 68 -68Z" fill={i ? north : south} strokeWidth={3} />
          <path d="M99-81 A128 128 0 0 1 99 81" stroke="#fffc" strokeWidth="3" />
          <text
            transform={`translate(114 0) rotate(${a})`}
            y="7"
            fontSize="22"
            fontWeight="800"
            textAnchor="middle"
            fill={ink}
          >
            {i ? "N" : "S"}
          </text>
        </g>
      ))}
      <g transform={`rotate(${rotation})`}>
        <circle r={90} fill="#95aab0" />
        <circle r="85" fill="#495969" />
        {[0, 180].map((a, i) => (
          <g key={a} transform={`rotate(${a})`}>
            <path
              d="M-61 -50Q0 -121 61 -50L45 -37H-45Z"
              fill={!running ? "#a0acb9" : Boolean(i) === positive ? south : north}
            />
            <path d="M-24 -46H24V0H-24Z" fill="#e4d9b9" />
            {rows(4).map((k) => (
              <rect key={k} x="-36" y={-54 + k * 7} width="72" height="8" rx="4" fill="#ff984d" />
            ))}
            <path d="M-26 -3 A26 26 0 0 1 26 -3L12 -3 A12 12 0 0 0 -12 -3Z" fill={i ? "#ec9257" : "#ffd090"} />
            <circle cy="-68" r="5" fill={i ? ink : "#fff9dc"} />
          </g>
        ))}
        <circle r="11" fill="#d0dfd9" />
      </g>
      {[0, 180].map((a, i) => (
        <g key={a} transform={`rotate(${a})`}>
          <path d="M0 -130V-53" stroke={ink} strokeWidth="10" />
          <path d="M0 -130V-53" stroke={i ? south : north} strokeWidth="5" />
          <rect x="-16" y="-109" width="32" height="52" rx="4" fill="#dddecf" />
          <path d="M0 -108L-10 -101L10 -94L-10 -87L10 -80L-10 -73L0 -65" />
          <rect x="-11" y="-66" width="22" height="39" rx="3" fill="#29354a" />
          <text y="-40" textAnchor="middle" fill="#fff" fontSize="17" fontWeight="700">
            {i ? "−" : "+"}
          </text>
        </g>
      ))}
    </>
  );
}
export function Cage() {
  return (
    <>
      <circle r="83" fill="#6d8895" />
      <circle r="64" fill="#9eb4ba" />
      {rows(24).map((i) => (
        <g key={i} transform={`rotate(${i * 15})`}>
          <rect x="65" y="-5" width="17" height="10" rx="4" fill="#ffab64" />
          <path d="M69 -2H78" stroke="#ffdeaa" strokeWidth="1.5" />
        </g>
      ))}
      {rows(6).map((i) => (
        <circle key={i} transform={`rotate(${i * 60})`} cx="51" r="8" fill="#354959" />
      ))}
      <path d="M39 0H76" stroke="#fffce0" strokeWidth="4" />
    </>
  );
}
export function StepRotor({ hybrid }: { hybrid: boolean }) {
  return (
    <>
      <circle r="82" fill={hybrid ? "#879da3" : "#344357"} />
      {hybrid ? (
        <>
          {rows(50).map((i) => (
            <g key={i} transform={`rotate(${i * 7.2})`}>
              <path d="M76 -2.6H88V2.6H76Z" fill="#f9ab70" strokeWidth="1" />
              <path transform="rotate(3.6)" d="M78 -2.4H86V2.4H78Z" fill={south} strokeWidth="1" />
            </g>
          ))}
          <circle r="72" fill="#ffd4a0" />
          <circle r="64" fill="#b67c60" />
          {rows(5).map((i) => (
            <circle key={i} transform={`rotate(${i * 72 + 36})`} cx="51" r="8" fill="#455667" />
          ))}
        </>
      ) : (
        rows(24).map((i) => (
          <path
            key={i}
            transform={`rotate(${i * 15})`}
            d="M37 -4.9L83 -11Q85 0 83 11L37 4.9Z"
            strokeWidth="1.5"
            fill={i % 2 ? south : north}
          />
        ))
      )}
      <path d="M39 0H79" stroke={ink} strokeWidth="6" />
      <path d="M39 0H79" stroke="#fffce0" strokeWidth="3" />
    </>
  );
}
