"use client";
import { Drawer } from "@base-ui/react/drawer";
import { Popover } from "@base-ui/react/popover";
import { Tooltip } from "@base-ui/react/tooltip";
import { type CSSProperties, type ReactElement, type ReactNode, type RefObject, useState } from "react";
import { Icon } from "../icons";
import { usePhone } from "./run";

type Side = "top" | "right" | "bottom" | "left";
type PopProps = {
  title: string;
  /** The button that opens it. Leave it out when something else controls `open`, and pass `anchor`. */
  trigger?: ReactElement<Record<string, unknown>>;
  /** What the popover points at when there is no trigger, such as a task in a drawing. */
  anchor?: Element | RefObject<Element | null> | null;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  side?: Side;
  align?: "start" | "center" | "end";
  width?: number;
  /** One line under the title, or anything that belongs right below it. */
  lead?: ReactNode;
  /** Where the keyboard goes afterwards. Only needed when the button that opened it may be gone by then. */
  after?: () => HTMLElement | null | undefined;
  children: ReactNode | ((close: () => void) => ReactNode);
};

/**
 * A small sheet of paper next to the button that opened it. On a phone it comes up from the bottom and can be swiped away.
 * Put the buttons in `<div className="pop-end">` as the last child.
 */
export function Pop({ title, trigger, anchor, open, onOpenChange, side = "bottom", align = "start", width = 400, lead, after, children }: PopProps) {
  const phone = usePhone();
  const [own, setOwn] = useState(false);
  const shown = open ?? own;
  const change = (next: boolean) => { if (open === undefined) setOwn(next); onOpenChange?.(next); };
  const close = () => change(false);
  const finalFocus = after && (() => after() ?? true);
  const body = (
    <>
      {lead && <div className="muted" style={{ marginBottom: 16 }}>{lead}</div>}
      {typeof children === "function" ? children(close) : children}
    </>
  );
  if (phone) return (
    <Drawer.Root open={shown} onOpenChange={change}>
      {trigger && <Drawer.Trigger render={trigger} />}
      <Drawer.Portal>
        <Drawer.Backdrop className="veil" />
        <Drawer.Viewport className="sheet-view">
          <Drawer.Popup className="sheet" finalFocus={finalFocus}>
            <Drawer.Content>
              <div className="pop-top">
                <Drawer.Title className="heading">{title}</Drawer.Title>
                <Drawer.Close className="btn icon" aria-label="Close"><Icon name="close" /></Drawer.Close>
              </div>
              {body}
            </Drawer.Content>
          </Drawer.Popup>
        </Drawer.Viewport>
      </Drawer.Portal>
    </Drawer.Root>
  );
  return (
    <Popover.Root open={shown} onOpenChange={change}>
      {trigger && <Popover.Trigger render={trigger} />}
      <Popover.Portal>
        <Popover.Positioner side={side} align={align} sideOffset={12} collisionPadding={16} anchor={anchor ?? undefined}>
          <Popover.Popup className="pop" finalFocus={finalFocus} style={{ "--w": `${width}px` } as CSSProperties}>
            <div className="pop-top">
              <Popover.Title className="heading">{title}</Popover.Title>
              <Popover.Close className="btn icon" aria-label="Close"><Icon name="close" /></Popover.Close>
            </div>
            {body}
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

/** Wrap neighbours in one group: after the first tip, the next ones appear at once and without motion. */
export const TipGroup = ({ children }: { children: ReactNode }) => <Tooltip.Provider delay={450} closeDelay={0} timeout={500}>{children}</Tooltip.Provider>;

/** A short name or fact for something that has no visible label. Phones don't show tips, so never hide anything important in one. */
export function Tip({ text, side = "top", children }: { text: ReactNode; side?: Side; children: ReactElement<Record<string, unknown>> }) {
  return (
    <Tooltip.Root>
      <Tooltip.Trigger render={children} />
      <Tooltip.Portal>
        <Tooltip.Positioner side={side} sideOffset={10} collisionPadding={12}>
          <Tooltip.Popup className="tip">{text}</Tooltip.Popup>
        </Tooltip.Positioner>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}
