"use client";

export function AvatarSmiley({
  src,
  name,
  size = "md",
  rounded = "full",
}: {
  src?: string | null;
  name: string;
  size?: "sm" | "md" | "lg" | "card" | "hero";
  rounded?: "full" | "card";
}) {
  const sizeClass =
    size === "sm"
      ? "w-9 h-9"
      : size === "md"
      ? "w-12 h-12"
      : size === "lg"
      ? "w-20 h-20"
      : size === "hero"
      ? "w-full h-72"
      : "w-full h-36";

  const radiusClass = rounded === "full" ? "rounded-full" : "rounded-[8px]";

  // Если загружен уже обработанный ч/б аватар со смайлом — выводим как есть; иначе стилизуем заглушку в точном стиле референса
  return (
    <div className={`relative overflow-hidden bg-[#181818] flex items-center justify-center shrink-0 ${sizeClass} ${radiusClass}`}>
      {src ? (
        <img src={src} alt={name} className="w-full h-full object-cover grayscale contrast-125" />
      ) : (
        <div className="w-full h-full bg-gradient-to-b from-[#2b2b2b] to-[#111111] flex items-center justify-center">
          <svg viewBox="0 0 120 120" className="w-[70%] h-[70%]" fill="none">
            <circle cx="60" cy="56" r="36" stroke="#ff8a1f" strokeWidth="7" strokeLinecap="round" />
            <ellipse cx="47" cy="49" rx="4.5" ry="7" fill="#ff8a1f" />
            <ellipse cx="73" cy="49" rx="4.5" ry="7" fill="#ff8a1f" />
            <path d="M43 65 C48 76, 72 76, 77 65" stroke="#ff8a1f" strokeWidth="6" strokeLinecap="round" />
            <path d="M55 92 L55 108 M64 91 L64 103 M82 78 L82 96" stroke="#ff8a1f" strokeWidth="5" strokeLinecap="round" />
          </svg>
        </div>
      )}
    </div>
  );
}
