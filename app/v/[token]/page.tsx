import type { Metadata } from "next";
import { Professor } from "@/components/Professor";

export const metadata: Metadata = { title: "Professor view" };
export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  return <Professor token={(await params).token} />;
}
