import type { Metadata } from "next";
import New from "@/components/parts/New";
import { Shell } from "@/components/shell/Shell";
import { blankFloors } from "@/lib/parts";

export const metadata: Metadata = { title: "New project" };
export default function Page() {
  return <Shell part="create" floors={blankFloors()}><New /></Shell>;
}
