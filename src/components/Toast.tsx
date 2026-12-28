"use client";

export function Toast({ message, leaving }: { message: string | null; leaving?: boolean }) {
  if (!message) return null;
  return (
    <div
      role="status"
      aria-live="polite"
      className={`fixed top-16 left-4 right-4 z-50 max-w-md mx-auto pointer-events-none ${
        leaving ? "opora-toast-out" : "opora-toast-in"
      }`}
    >
      <div className="bg-white text-black font-bold text-[14px] leading-snug px-4 py-3 rounded-[8px] border border-[#303030]">
        {message}
      </div>
    </div>
  );
}
