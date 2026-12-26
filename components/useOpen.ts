"use client";
import { createElement, Fragment, useState } from "react";
import { useRouter } from "next/navigation";
import { api, setToken } from "@/lib/client";
import { ErrorNote } from "./kit";

export function useOpen() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function open(url: string, body: unknown) {
    setBusy(true);
    setError(null);
    try {
      const { id, token } = await api<{ id: string; token: string }>(url, { body });
      setToken(id, token);
      router.push(`/p/${id}${url === "/api/projects" ? "?part=create" : ""}`);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }
  return { open, busy, error, setError };
}

export function SampleButton({ quiet = false }: { quiet?: boolean }) {
  const { open, busy, error } = useOpen();
  return createElement(Fragment, null,
    createElement("button", {
      type: "button", className: quiet ? "btn quiet" : "btn", disabled: busy,
      "aria-busy": busy, onClick: () => open("/api/sample", {}),
    }, busy ? "Opening" : "Open a sample project"),
    error && createElement(ErrorNote, { message: error }),
  );
}
