import type { Metadata } from "next";
import { Suspense } from "react";
import { Loading } from "@/components/kit";
import { Project } from "@/components/project/Project";

export const metadata: Metadata = { title: "Project" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <Suspense fallback={<Loading />}><Project id={(await params).id} /></Suspense>;
}
