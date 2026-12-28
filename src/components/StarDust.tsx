"use client";

const DOTS = [
  { top: "14%", left: "8%", size: 3, op: 0.45 },
  { top: "24%", left: "86%", size: 4, op: 0.55 },
  { top: "41%", left: "78%", size: 3, op: 0.35 },
  { top: "53%", left: "16%", size: 4, op: 0.4 },
  { top: "68%", left: "72%", size: 5, op: 0.45 },
  { top: "79%", left: "26%", size: 3, op: 0.5 },
  { top: "86%", left: "90%", size: 3, op: 0.4 },
];

export function StarDust() {
  return (
    <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden" aria-hidden="true">
      {DOTS.map((d, i) => (
        <span
          key={i}
          className="absolute rounded-full bg-white"
          style={{
            top: d.top,
            left: d.left,
            width: `${d.size}px`,
            height: `${d.size}px`,
            opacity: d.op,
          }}
        />
      ))}
    </div>
  );
}
