"use client";
import { Icon } from "./kit";
import css from "./strengths.module.css";

export function FilePick({ label, busy, disabled, onPick }: { label: string; busy: boolean; disabled?: boolean; onPick: (file: File) => void }) {
  return (
    <label className={`btn ${css.pick}`} aria-busy={busy} aria-disabled={disabled}>
      <input type="file" accept="application/pdf,.pdf" disabled={disabled} onChange={(e) => {
        const file = e.target.files?.[0];
        e.target.value = "";
        if (file) onPick(file);
      }} />
      <Icon name="file" />{busy ? "Reading" : label}
    </label>
  );
}
