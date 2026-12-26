import type { Metadata, Viewport } from "next";
import { Be_Vietnam_Pro } from "next/font/google";
import type { ReactNode } from "react";
import "./globals.css";

const font = Be_Vietnam_Pro({ subsets: ["latin", "vietnamese"], weight: ["400", "500", "600"], variable: "--font", display: "swap" });

export const metadata: Metadata = {
  title: { default: "Splitty: fair group projects", template: "%s | Splitty" },
  description: "Paste your assignment, say what you're good at, and get a fair plan everyone agrees to and your professor can see.",
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover" };

const theme = `try{document.documentElement.dataset.theme=localStorage.getItem("theme")||(matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light")}catch{document.documentElement.dataset.theme="light"}`;

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={font.variable} suppressHydrationWarning>
      <body>
        {/* Not in <head>: Netlify adds a comment there, which makes React fail to match a script beside it. */}
        <script dangerouslySetInnerHTML={{ __html: theme }} />
        {children}
      </body>
    </html>
  );
}
