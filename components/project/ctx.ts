import type { Part } from "@/lib/parts";
import type { MemberView } from "@/lib/types";

/** Sends one action to the server and gives back the updated project. Throws an Error with a message made for the screen. */
export type Act = (body: Record<string, unknown> | FormData) => Promise<MemberView>;

/** Everything a part of the project needs. Every part gets the same object. */
export type Ctx = {
  p: MemberView;
  act: Act;
  /** Name for an ID, "AI" for work AI confirmed, "someone" for a person who left. */
  nameOf: (id: string | null | undefined) => string;
  /** Marker color 1 to 7 for an ID, 0 for nobody. Goes into `data-person` or the `person` prop of the kit. */
  colorOf: (id: string | null | undefined) => number;
  /** Address of a part, for links. `view` is the tab inside Tick and Professor, or a page such as "settings". */
  href: (part: Part, view?: string) => string;
  /** Goes there without loading a new page. */
  go: (part: Part, view?: string) => void;
  /** What `view=` says in the address, or null. */
  view: string | null;
};
