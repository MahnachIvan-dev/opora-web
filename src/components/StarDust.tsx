"use client";

const SNOW_DOTS = [
  { left: "6%", size: 3, dur: "8s", delay: "-1.2s", op: 0.45 },
  { left: "14%", size: 4, dur: "11s", delay: "-4.5s", op: 0.35 },
  { left: "21%", size: 2.5, dur: "15s", delay: "-8.1s", op: 0.5 },
  { left: "29%", size: 3.5, dur: "8s", delay: "-3.4s", op: 0.4 },
  { left: "36%", size: 3, dur: "11s", delay: "-9.2s", op: 0.35 },
  { left: "44%", size: 4, dur: "15s", delay: "-2.7s", op: 0.45 },
  { left: "52%", size: 2.5, dur: "8s", delay: "-6.0s", op: 0.5 },
  { left: "59%", size: 3.5, dur: "11s", delay: "-1.9s", op: 0.4 },
  { left: "67%", size: 3, dur: "15s", delay: "-11.4s", op: 0.35 },
  { left: "74%", size: 4.5, dur: "8s", delay: "-5.1s", op: 0.45 },
  { left: "81%", size: 3, dur: "11s", delay: "-7.6s", op: 0.4 },
  { left: "87%", size: 2.5, dur: "15s", delay: "-3.8s", op: 0.5 },
  { left: "92%", size: 4, dur: "8s", delay: "-2.2s", op: 0.35 },
  { left: "96%", size: 3, dur: "11s", delay: "-10.1s", op: 0.4 },
];

export function StarDust({ enabled = true }: { enabled?: boolean }) {
  if (!enabled) return null;
  return (
    <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden" aria-hidden="true">
      {SNOW_DOTS.map((d, i) => (
        <span
          key={i}
          className="absolute top-0 rounded-full bg-white snow-dot"
          style={{
            left: d.left,
            width: `${d.size}px`,
            height: `${d.size}px`,
            opacity: d.op,
            animationDuration: d.dur,
            animationDelay: d.delay,
          }}
        />
      ))}
    </div>
  );
}
