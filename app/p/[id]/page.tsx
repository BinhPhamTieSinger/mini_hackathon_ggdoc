import type { Metadata } from "next";
import { Header } from "@/components/ui";
import { Workspace } from "@/components/Workspace";

export const metadata: Metadata = { title: "Project" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <><Header /><main className="wrap page"><Workspace id={(await params).id} /></main></>;
}
