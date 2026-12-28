"use client";

export function DrippingStar({
  index,
  filled,
  waveKey,
  size = "lg",
  onClick,
}: {
  index: number;
  filled: boolean;
  waveKey: number;
  size?: "md" | "lg";
  onClick: () => void;
}) {
  const dim = size === "lg" ? "w-14 h-20" : "w-10 h-14";
  const delayMs = index * 55;

  return (
    <button
      type="button"
      aria-label={`Оценка ${index + 1} из 5`}
      aria-pressed={filled}
      onClick={onClick}
      className={`opora-btn relative flex items-start justify-center focus-visible:outline-[#ff8a1f] ${dim}`}
    >
      <svg
        key={filled ? `on-${waveKey}` : "off"}
        viewBox="0 0 80 110"
        className={`w-full h-full overflow-visible ${filled ? "star-pop-anim" : ""}`}
        style={filled ? { animationDelay: `${delayMs}ms` } : undefined}
        fill="none"
      >
        {/* Неактивный контур звезды */}
        <path
          d="M40 6 L49.5 26.2 L71.8 29.2 L55.6 44.7 L59.6 66.8 L40 56.2 L20.4 66.8 L24.4 44.7 L8.2 29.2 L30.5 26.2 Z"
          fill="#161616"
          stroke="#303030"
          strokeWidth="3.5"
          strokeLinejoin="round"
        />

        {/* Заливка снизу вверх как краска в банке (clip-path 0.35s, delay n*55ms) */}
        {filled && (
          <path
            d="M40 6 L49.5 26.2 L71.8 29.2 L55.6 44.7 L59.6 66.8 L40 56.2 L20.4 66.8 L24.4 44.7 L8.2 29.2 L30.5 26.2 Z"
            fill="#ff8a1f"
            stroke="#ff8a1f"
            strokeWidth="3.5"
            strokeLinejoin="round"
            className="star-fill-anim"
            style={{ animationDelay: `${delayMs}ms` }}
          />
        )}

        {/* Потёки краски: stroke-dashoffset 30 -> 0, 0.7s ease-in, delay +180ms */}
        {filled && (
          <g>
            <path
              d="M25 62 L25 90"
              stroke="#ff8a1f"
              strokeWidth="6"
              strokeLinecap="round"
              className="star-drip-anim"
              style={{ animationDelay: `${delayMs + 180}ms` }}
            />
            <path
              d="M41 56 L41 78"
              stroke="#ff8a1f"
              strokeWidth="5"
              strokeLinecap="round"
              className="star-drip-anim"
              style={{ animationDelay: `${delayMs + 240}ms` }}
            />
            <path
              d="M56 62 L56 84"
              stroke="#ff8a1f"
              strokeWidth="5.5"
              strokeLinecap="round"
              className="star-drip-anim"
              style={{ animationDelay: `${delayMs + 300}ms` }}
            />
          </g>
        )}
      </svg>
    </button>
  );
}
