"use client";

import "./moment.css";
import type { ReactNode } from "react";
import { useEffect, useRef } from "react";

import type { CustomProperties } from "@/components/home/span";

/** What happens in the picture, each drawn in moment.css:
 * `dissolve` fades the before picture off the result, so what changed goes;
 * `extend` opens the frame from the original photo to the new edges;
 * `join` closes four tiles into one surface;
 * `lift` takes a picture apart into its layers;
 * `redraw` wipes the result in over the photo with a soft edge;
 * `sweep` runs the seam of a split picture in from the right. */
export type MomentKind =
  | "dissolve"
  | "extend"
  | "join"
  | "lift"
  | "redraw"
  | "sweep";

/** A moment plays once this much of it is on screen, or once it fills this
 * much of a screen shorter than itself. */
const SHOWN = 0.6;

function isShown(entry: IntersectionObserverEntry): boolean {
  const screen = entry.rootBounds?.height ?? window.innerHeight;

  return (
    entry.intersectionRatio >= SHOWN ||
    entry.intersectionRect.height >= screen * SHOWN
  );
}

/** Whether the reader should see this one play: it is still below the screen
 * and they haven't asked for less motion. */
function isAhead(element: HTMLElement): boolean {
  return (
    !window.matchMedia("(prefers-reduced-motion: reduce)").matches &&
    element.getBoundingClientRect().top >= window.innerHeight
  );
}

async function play(element: HTMLElement) {
  // Settled, not resolved: a picture that fails to load must not leave the
  // rest held at the start.
  await Promise.allSettled(
    [...element.querySelectorAll("img")].map(async (image) => {
      await image.decode();
    })
  );
  element.dataset.moment = "play";
}

/** Set the moment to its start and play it once it is shown. Returns the way
 * to call it off, back to finished. */
function hold(element: HTMLElement): () => void {
  element.dataset.moment = "held";

  const observer = new IntersectionObserver(
    (entries) => {
      if (entries.some((entry) => isShown(entry))) {
        observer.disconnect();
        void play(element);
      }
    },
    { threshold: Array.from({ length: 11 }, (_, step) => step / 10) }
  );

  observer.observe(element);

  return () => {
    observer.disconnect();
    delete element.dataset.moment;
  };
}

/** A picture that shows its edit happening, once, as the reader reaches it.
 * It is drawn finished; only when script finds it still below the screen is it
 * set back to its start (`held`) to `play` later. So without script, with
 * reduced motion, or when the page opens part-way down, the reader simply
 * sees the result. */
export function Moment({
  children,
  className,
  kind,
  style,
}: {
  readonly children: ReactNode;
  readonly className?: string;
  readonly kind: MomentKind;
  readonly style?: CustomProperties;
}) {
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const element = ref.current;

    return element !== null && isAhead(element) ? hold(element) : undefined;
  }, []);

  return (
    <div className={className} data-kind={kind} ref={ref} style={style}>
      {children}
    </div>
  );
}
