"use client";
import { Dialog } from "@base-ui/react/dialog";
import Link from "next/link";
import { type ReactNode, useState } from "react";
import { longDate, shortDate, timeLeft } from "@/lib/client";
import { type Part, type Storey, blankFloors } from "@/lib/parts";
import { Icon } from "../icons";
import { Sky } from "./Sky";
import { Theme } from "./Theme";
import { Tower } from "./Tower";
import { Wordmark } from "./Wordmark";
import css from "./shell.module.css";

export type ShellProps = {
  part: Part;
  floors: Storey[];
  /** Left out before a project exists. */
  facts?: { name: string; deadline: string; me?: string; now?: string };
  href?: (part: Part) => string;
  go?: (part: Part) => void;
  /** Sits under the title block, and in the menu on phones. */
  extra?: ReactNode;
  children: ReactNode;
};

/** The tower menu with the page beside it. On phones the tower opens over the whole screen. */
export function Shell({ part, floors, facts, href, go, extra, children }: ShellProps) {
  const [menu, setMenu] = useState(false);
  const here = floors.find((f) => f.key === part)!;
  return (
    <div className={css.shell}>
      <div className={`${css.back} ${css.wide}`}><Sky part={part} shape="tower" /></div>
      <div className={`${css.back} ${css.narrow}`}><Sky part={part} shape="phone" /></div>
      <header className={css.side}>
        <Wordmark />
        <Tower part={part} floors={floors} href={href} go={go} />
        {facts && (
          <dl className={css.block}>
            <div><dt>Project</dt><dd>{facts.name}</dd></div>
            <div className={css.two}><div><dt>Due</dt><dd>{shortDate(facts.deadline)} {facts.deadline.slice(0, 4)}</dd></div><div><dt>Time left</dt><dd>{timeLeft(facts.deadline).replace(" left", "")}</dd></div></div>
            {facts.me && <div><dt>You</dt><dd>{facts.me}</dd></div>}
            {facts.now && <div><dt>Now</dt><dd>{facts.now}</dd></div>}
          </dl>
        )}
        {extra}
        <div className={css.foot}><Link href="/how" className="btn quiet small">How it works</Link><Theme label /></div>
      </header>
      <div className={css.top}>
        <Wordmark />
        <Dialog.Root open={menu} onOpenChange={setMenu}>
          <Dialog.Trigger className="btn"><Icon name="tower" /><span className="sr">Menu, now at </span>{here.name}</Dialog.Trigger>
          <Dialog.Portal>
            <Dialog.Popup className={css.menu}>
              <Sky part={part} shape="tower" />
              <div className={css.menuTop}><Wordmark /><Dialog.Close className="btn icon" aria-label="Close"><Icon name="close" /></Dialog.Close></div>
              <Dialog.Title className="sr">Menu</Dialog.Title>
              {facts && <p className={css.about}><strong>{facts.name}</strong><br />Due {longDate(facts.deadline)}, {timeLeft(facts.deadline).toLowerCase()}{facts.me && <><br />You are {facts.me}.</>}</p>}
              <div className={css.foot}><Link href="/how" className="btn quiet small">How it works</Link><Theme label /></div>
              {extra}
              <Tower size="phone" part={part} floors={floors} href={href} go={(k) => { setMenu(false); go?.(k); }} />
            </Dialog.Popup>
          </Dialog.Portal>
        </Dialog.Root>
      </div>
      <main className={css.main} id="main">{children}</main>
    </div>
  );
}

/** Pages outside a project: wordmark, "How it works" and the theme switch on top. `below` spans both columns. */
export function Page({ tower = false, below, children }: { tower?: boolean; below?: ReactNode; children: ReactNode }) {
  const floors = blankFloors();
  return (
    <main className={css.page}>
      {tower && <div className={`${css.back} ${css.wide}`}><Sky part="create" shape="tower" /></div>}
      <div className={`${css.back} ${css.narrow}`}><Sky part="create" shape="phone" /></div>
      <header className={css.head}><Wordmark /><nav aria-label="Site"><Link href="/how" className="btn quiet">How it works</Link><Theme /></nav></header>
      <div className={tower ? css.beside : css.alone}>
        {tower && <div className={css.wide}><Tower part="create" floors={floors} href={() => "/new"} /></div>}
        <div className={css.content}>{children}</div>
      </div>
      {below}
    </main>
  );
}
