"use client";
import { Rich } from "@/components/Rich";
import { getT, type Locale } from "@/lib/i18n";

/** The formulas the SAT gives in the Math section. */
const ITEMS: string[] = [
  String.raw`\( A = \pi r^2 \)`,
  String.raw`\( C = 2\pi r \)`,
  String.raw`\( A = \ell w \)`,
  String.raw`\( A = \tfrac{1}{2} b h \)`,
  String.raw`\( c^2 = a^2 + b^2 \)`,
  String.raw`\( 30^\circ\!-\!60^\circ\!-\!90^\circ:\; x,\; x\sqrt{3},\; 2x \)`,
  String.raw`\( 45^\circ\!-\!45^\circ\!-\!90^\circ:\; s,\; s,\; s\sqrt{2} \)`,
  String.raw`\( V = \ell w h \)`,
  String.raw`\( V = \pi r^2 h \)`,
  String.raw`\( V = \tfrac{4}{3}\pi r^3 \)`,
  String.raw`\( V = \tfrac{1}{3}\pi r^2 h \)`,
  String.raw`\( V = \tfrac{1}{3}\ell w h \)`,
];

export function ReferenceSheet({ locale, onClose }: { locale: Locale; onClose: () => void }) {
  const t = getT(locale);
  return (
    <div className="modal-bg" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="ref-h" style={{ maxWidth: 620 }}>
        <h3 id="ref-h">{t("ref_h")}</h3>
        <div className="refgrid">
          {ITEMS.map((f, i) => <div key={i}><Rich text={f} /></div>)}
        </div>
        <p className="muted" style={{ fontSize: 14 }}>{t("ref_notes")}</p>
        <div className="row end"><button className="btn" onClick={onClose} autoFocus>{t("close")}</button></div>
      </div>
    </div>
  );
}
