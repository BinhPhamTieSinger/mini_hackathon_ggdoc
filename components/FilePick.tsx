import { Icon } from "./icons";
import { Dots } from "./ui";

/** A file input that looks like every other button. */
export function FilePick({ label, busy, disabled, onPick }: { label: string; busy: boolean; disabled?: boolean; onPick: (file: File) => void }) {
  return (
    <label className={`btn file${disabled ? " off" : ""}`} aria-busy={busy}>
      <input type="file" accept="application/pdf,.pdf" disabled={disabled} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) onPick(f); }} />
      {busy ? <><Dots />Reading</> : <><Icon name="file" />{label}</>}
    </label>
  );
}
