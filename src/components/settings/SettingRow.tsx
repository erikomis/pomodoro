import type { ReactNode } from "react";

interface Props {
  label: string;
  children: ReactNode;
}

export default function SettingRow({ label, children }: Props) {
  return (
    <div className="flex items-center justify-between py-3 px-2">
      <span className="text-base">{label}</span>
      {children}
    </div>
  );
}
