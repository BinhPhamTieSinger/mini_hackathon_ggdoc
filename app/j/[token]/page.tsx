import type { Metadata } from "next";
import { Join } from "@/components/Join";
import { Page as Frame } from "@/components/shell/Shell";

export const metadata: Metadata = { title: "Join" };
export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  return <Frame><Join token={(await params).token} /></Frame>;
}
