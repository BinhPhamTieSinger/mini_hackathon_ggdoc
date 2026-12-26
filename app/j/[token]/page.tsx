import type { Metadata } from "next";
import { Join } from "@/components/Join";
import { Header } from "@/components/ui";

export const metadata: Metadata = { title: "Join" };
export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  return <><Header /><main className="wrap page"><Join token={(await params).token} /></main></>;
}
