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
      ? "w-full h-64"
      : "w-full h-36";

  const radiusClass = rounded === "full" ? "rounded-full" : "rounded-[8px]";

  return (
    <div className={`relative overflow-hidden bg-[#161616] flex items-center justify-center shrink-0 ${sizeClass} ${radiusClass}`}>
      {src ? (
        <img src={src} alt={name} className="w-full h-full object-cover grayscale contrast-125" />
      ) : (
        <div className="w-full h-full bg-[#161616] flex items-center justify-center">
          <svg viewBox="0 0 120 132" className="w-[72%] h-[72%]" fill="none">
            <path
              d="M60 18 C85 17, 100 35, 99 58 C98 82, 80 96, 58 95 C35 94, 20 77, 21 55 C22 33, 38 19, 60 18"
              stroke="#ff8a1f"
              strokeWidth="7"
              strokeLinecap="round"
            />
            <ellipse cx="47" cy="48" rx="4.5" ry="7.5" fill="#ff8a1f" />
            <ellipse cx="73" cy="48" rx="4.5" ry="7.5" fill="#ff8a1f" />
            <path d="M42 66 C48 79, 72 79, 78 65" stroke="#ff8a1f" strokeWidth="6.5" strokeLinecap="round" />
            <path d="M38 89 L38 109 M50 95 L50 119 M62 96 L62 112 M74 94 L74 115 M86 86 L86 105" stroke="#ff8a1f" strokeWidth="4.8" strokeLinecap="round" />
          </svg>
        </div>
      )}
    </div>
  );
}
