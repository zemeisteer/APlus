"use client";
import { useEffect } from "react";

/** Scrolls heatmaps to the most recent week on narrow screens. */
export function ScrollEnd() {
  useEffect(() => {
    document.querySelectorAll<HTMLElement>(".hm-scroll").forEach((e) => { e.scrollLeft = e.scrollWidth; });
  }, []);
  return null;
}
