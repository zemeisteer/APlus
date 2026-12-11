"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** After returning from Click/Payme the payment may be confirmed a few seconds later: re-check for up to 2 minutes. */
export function AutoRefresh({ every = 4000, max = 30 }: { every?: number; max?: number }) {
  const router = useRouter();
  useEffect(() => {
    let n = 0;
    const id = setInterval(() => {
      if (document.visibilityState !== "visible") return;
      if (++n > max) return clearInterval(id);
      router.refresh();
    }, every);
    return () => clearInterval(id);
  }, [router, every, max]);
  return null;
}
