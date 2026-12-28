"use client";

export function SmileyLoader({
  progress = 100,
  exiting = false,
}: {
  progress?: number;
  exiting?: boolean;
}) {
  return (
    <div
      className={`fixed inset-0 z-50 bg-black text-white flex flex-col items-center justify-center p-6 ${
        exiting ? "loader-exiting pointer-events-none" : ""
      }`}
      role="status"
      aria-label="Загрузка Точки опоры"
    >
      <div className="loader-smiley-wrap flex flex-col items-center">
        <svg viewBox="0 0 160 185" className="w-36 h-40 overflow-visible" fill="none">
          {/* 1. Кольцо: 0.75s, старт 0s */}
          <path
            data-stroke="ring"
            pathLength={1}
            d="M80 22 C114 21, 134 45, 133 75 C132 108, 108 128, 78 127 C46 126, 26 102, 27 72 C28 42, 50 23, 80 22"
            stroke="#ff8a1f"
            strokeWidth="8.5"
            strokeLinecap="round"
            className="loader-stroke"
            style={{ animationDuration: "0.75s", animationDelay: "0s" }}
          />
          {/* 2. Вторая дуга (живой двойной штрих баллончиком): 0.3s, старт 0.55s */}
          <path
            data-stroke="arc2"
            pathLength={1}
            d="M36 47 C52 24, 96 19, 121 40"
            stroke="#ff8a1f"
            strokeWidth="5"
            strokeLinecap="round"
            className="loader-stroke"
            style={{ animationDuration: "0.3s", animationDelay: "0.55s" }}
          />
          {/* 3. Левый глаз: 0.16s, старт 0.8s */}
          <path
            data-stroke="eye-l"
            pathLength={1}
            d="M61 56 C59 64, 59 71, 61 76 C63 71, 63 64, 61 56"
            stroke="#ff8a1f"
            strokeWidth="8"
            strokeLinecap="round"
            className="loader-stroke"
            style={{ animationDuration: "0.16s", animationDelay: "0.8s" }}
          />
          {/* 4. Правый глаз: 0.16s, старт 0.95s */}
          <path
            data-stroke="eye-r"
            pathLength={1}
            d="M99 55 C97 63, 97 70, 99 75 C101 70, 101 63, 99 55"
            stroke="#ff8a1f"
            strokeWidth="8"
            strokeLinecap="round"
            className="loader-stroke"
            style={{ animationDuration: "0.16s", animationDelay: "0.95s" }}
          />
          {/* 5. Рот: 0.35s, старт 1.1s */}
          <path
            data-stroke="mouth"
            pathLength={1}
            d="M52 88 C62 108, 99 107, 109 86"
            stroke="#ff8a1f"
            strokeWidth="8"
            strokeLinecap="round"
            className="loader-stroke"
            style={{ animationDuration: "0.35s", animationDelay: "1.1s" }}
          />
          {/* 6. Потёки (ровно 6 шт): 0.9s, старт 1.25s */}
          <path
            data-stroke="drip-1"
            pathLength={1}
            d="M44 114 L44 148"
            stroke="#ff8a1f"
            strokeWidth="5.5"
            strokeLinecap="round"
            className="loader-stroke"
            style={{ animationDuration: "0.9s", animationDelay: "1.25s" }}
          />
          <path
            data-stroke="drip-2"
            pathLength={1}
            d="M62 125 L62 172"
            stroke="#ff8a1f"
            strokeWidth="6.5"
            strokeLinecap="round"
            className="loader-stroke"
            style={{ animationDuration: "0.9s", animationDelay: "1.32s" }}
          />
          <path
            data-stroke="drip-3"
            pathLength={1}
            d="M78 127 L78 158"
            stroke="#ff8a1f"
            strokeWidth="5"
            strokeLinecap="round"
            className="loader-stroke"
            style={{ animationDuration: "0.9s", animationDelay: "1.38s" }}
          />
          <path
            data-stroke="drip-4"
            pathLength={1}
            d="M93 125 L93 166"
            stroke="#ff8a1f"
            strokeWidth="6"
            strokeLinecap="round"
            className="loader-stroke"
            style={{ animationDuration: "0.9s", animationDelay: "1.44s" }}
          />
          <path
            data-stroke="drip-5"
            pathLength={1}
            d="M111 116 L111 151"
            stroke="#ff8a1f"
            strokeWidth="5"
            strokeLinecap="round"
            className="loader-stroke"
            style={{ animationDuration: "0.9s", animationDelay: "1.5s" }}
          />
          <path
            data-stroke="drip-6"
            pathLength={1}
            d="M126 98 L126 130"
            stroke="#ff8a1f"
            strokeWidth="4.5"
            strokeLinecap="round"
            className="loader-stroke"
            style={{ animationDuration: "0.9s", animationDelay: "1.56s" }}
          />
        </svg>

        <div className="mt-3 flex items-center gap-1 opora-h1 text-[22px]">
          <span className="text-white">Точка</span>
          <span
            className="bg-[#ff8a1f] text-black inline-block"
            style={{ padding: "0.1em 0.16em 0.17em", borderRadius: "0.17em" }}
          >
            опоры
          </span>
        </div>
        <p className="opora-slogan text-[13px] text-[#a6a6a6] mt-2">место, где тебя услышат</p>
      </div>

      {/* Оранжевая полоса прогресса внизу, 4px (раздел 05) */}
      <div className="fixed bottom-0 left-0 right-0 h-[4px] bg-[#161616]">
        <div
          className="h-full bg-[#ff8a1f] transition-all duration-300 ease-out"
          style={{ width: `${Math.min(100, Math.max(8, progress))}%` }}
        />
      </div>
    </div>
  );
}
