"use client";
import { useEffect, useState } from "react";
import { Icon } from "../icons";

/** Switches between light and dark. With a label it reads as a quiet link, without one it is an icon. */
export function Theme({ label = false }: { label?: boolean }) {
  const [theme, setTheme] = useState<string | null>(null);
  useEffect(() => setTheme(document.documentElement.dataset.theme ?? "light"), []);
  const next = theme === "dark" ? "light" : "dark";
  const flip = () => {
    document.documentElement.dataset.theme = next;
    localStorage.setItem("theme", next);
    setTheme(next);
  };
  const text = `Switch to ${next} theme`;
  return (
    <button type="button" className={label ? "btn quiet small" : "btn icon"} onClick={flip} aria-label={label ? undefined : text}>
      <Icon name={next === "dark" ? "moon" : "sun"} />{label && text}
    </button>
  );
}
