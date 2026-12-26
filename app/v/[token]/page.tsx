import type { Metadata } from "next";
import { Professor } from "@/components/Professor";
import { Header } from "@/components/ui";

export const metadata: Metadata = { title: "Professor view" };
export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  return <><Header /><main className="wrap page"><Professor token={(await params).token} /></main></>;
}
