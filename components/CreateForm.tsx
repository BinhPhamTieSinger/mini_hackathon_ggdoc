"use client";
import { useRouter } from "next/navigation";
import { type FormEvent, useRef, useState } from "react";
import { addDays, api, setToken } from "@/lib/client";
import { today } from "@/lib/rules";
import { SAMPLE_BRIEF, SAMPLE_NAME } from "@/lib/sample";
import { Dots, ErrorNote } from "./ui";

export function CreateForm() {
  const router = useRouter();
  const form = useRef<HTMLFormElement>(null);
  const [busy, setBusy] = useState<"create" | "sample" | null>(null);
  const [error, setError] = useState<string | null>(null);

  const open = async (kind: "create" | "sample", url: string, body: unknown) => {
    setBusy(kind);
    setError(null);
    try {
      const { id, token } = await api<{ id: string; token: string }>(url, { body });
      setToken(id, token);
      router.push(`/p/${id}`);
    } catch (e) {
      setError((e as Error).message);
      setBusy(null);
    }
  };
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    void open("create", "/api/projects", Object.fromEntries(new FormData(e.currentTarget)));
  };
  const fillBrief = () => {
    const f = form.current!;
    (f.elements.namedItem("name") as HTMLInputElement).value = SAMPLE_NAME;
    (f.elements.namedItem("brief_text") as HTMLTextAreaElement).value = SAMPLE_BRIEF;
    (f.elements.namedItem("deadline") as HTMLInputElement).value = addDays(today(), 21);
    (f.elements.namedItem("leader_name") as HTMLInputElement).focus();
  };

  return (
    <form ref={form} className="stack" style={{ gap: 20 }} onSubmit={submit}>
      <div className="field"><label htmlFor="name">Project name</label><input className="input" id="name" name="name" required maxLength={120} autoComplete="off" /></div>
      <div className="pair">
        <div className="field"><label htmlFor="deadline">Deadline</label><input className="input" id="deadline" name="deadline" type="date" required min={today()} suppressHydrationWarning /></div>
        <div className="field"><label htmlFor="leader_name">Your name</label><input className="input" id="leader_name" name="leader_name" required maxLength={60} autoComplete="given-name" /></div>
      </div>
      <div className="field">
        <div className="row between"><label className="label" htmlFor="brief_text">Assignment brief</label></div>
        <textarea className="input" id="brief_text" name="brief_text" required maxLength={20000} placeholder="Paste everything your professor gave you" />
      </div>
      <ErrorNote message={error} />
      <button className="btn primary" disabled={!!busy} aria-busy={busy === "create"}>{busy === "create" ? <><Dots />Creating</> : "Create project"}</button>
      <div className="row" style={{ justifyContent: "center", gap: 4 }}>
        <button type="button" className="btn quiet small" style={{ margin: 0 }} onClick={fillBrief}>Use a sample brief</button>
        <button type="button" className="btn quiet small" style={{ margin: 0 }} disabled={!!busy} onClick={() => open("sample", "/api/sample", {})}>{busy === "sample" ? "Opening" : "Open a sample project"}</button>
      </div>
    </form>
  );
}
