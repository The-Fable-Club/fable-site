"use client";

import { useEffect, useState } from "react";

/**
 * Tracks which of the given element ids is crossing the upper-middle of the
 * viewport (or the last section when scrolled to the bottom). `resetKey`
 * re-runs tracking after client navigation (the home page's sections only
 * exist while it is mounted).
 */
export function useActiveSection(ids: readonly string[], resetKey?: string) {
  const [current, setCurrent] = useState<string>(ids[0]);

  useEffect(() => {
    const els = ids
      .map((id) => document.getElementById(id))
      .filter((e): e is HTMLElement => !!e);
    if (!els.length) return;

    let raf = 0;
    const measure = () => {
      raf = 0;
      const doc = document.documentElement;
      if (doc.scrollHeight > window.innerHeight && window.scrollY + window.innerHeight >= doc.scrollHeight - 4) {
        setCurrent(els[els.length - 1].id);
        return;
      }
      const trigger = Math.min(window.innerHeight * 0.4, 320);
      let active = els[0].id;
      for (const el of els) {
        if (el.getBoundingClientRect().top <= trigger) active = el.id;
        else break;
      }
      setCurrent(active);
    };

    const schedule = () => {
      if (!raf) raf = requestAnimationFrame(measure);
    };

    measure();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      if (raf) cancelAnimationFrame(raf);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetKey, ids.join("|")]);

  return current;
}
