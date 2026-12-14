"use client";
import { useEffect, useState, type ReactNode } from "react";

/**
 * Tabs for one long form: every panel stays in the DOM (so one Save sends all fields), only the
 * active one is shown. The active tab is kept in `?tab=` and in a hidden `tab` input for the redirect.
 */
export function Tabs({ tabs, initial, label }: { tabs: { id: string; label: string; body: ReactNode }[]; initial?: string; label: string }) {
  const [on, setOn] = useState(tabs.some((x) => x.id === initial) ? initial! : tabs[0].id);
  useEffect(() => {
    const u = new URL(window.location.href);
    u.searchParams.set("tab", on);
    u.searchParams.delete("saved");
    window.history.replaceState(null, "", u);
  }, [on]);
  return (
    <>
      <input type="hidden" name="tab" value={on} />
      <div className="tabs" role="tablist" aria-label={label}>
        {tabs.map((x) => (
          <button
            key={x.id}
            type="button"
            role="tab"
            id={`tab-${x.id}`}
            aria-selected={on === x.id}
            aria-controls={`tp-${x.id}`}
            onClick={() => setOn(x.id)}
          >
            {x.label}
          </button>
        ))}
      </div>
      {tabs.map((x) => (
        <div key={x.id} role="tabpanel" id={`tp-${x.id}`} aria-labelledby={`tab-${x.id}`} hidden={on !== x.id}>
          {x.body}
        </div>
      ))}
    </>
  );
}
