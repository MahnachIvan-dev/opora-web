"use client";

export function TopBar({
  roleLabel,
  devBypass,
  currentDevRole,
  onSwitchDevRole,
}: {
  roleLabel: string;
  devBypass?: boolean;
  currentDevRole?: string;
  onSwitchDevRole?: (r: "client" | "admin" | "owner") => void;
}) {
  return (
    <header className="sticky top-0 z-30 flex items-center justify-between bg-black/90 backdrop-blur px-4 py-3">
      <div className="flex items-center gap-1 font-extrabold text-[18px] tracking-tight leading-none">
        <span className="text-white">Точка</span>
        <span className="bg-[#ff8a1f] text-black px-1.5 py-0.5 rounded-[6px]">опоры</span>
      </div>

      <div className="flex items-center gap-2">
        {devBypass && onSwitchDevRole ? (
          <select
            value={currentDevRole}
            onChange={(e) => onSwitchDevRole(e.target.value as any)}
            className="bg-[#181818] border border-[#2b2b2b] text-xs text-neutral-300 rounded-[6px] px-2 py-1 outline-none"
          >
            <option value="client">Клиент</option>
            <option value="admin">Админ</option>
            <option value="owner">Владелец</option>
          </select>
        ) : (
          <span className="text-sm text-neutral-400">{roleLabel}</span>
        )}
      </div>
    </header>
  );
}
