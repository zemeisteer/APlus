"use client";
import { startTransition, useActionState, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Combobox, DateInput, Modal } from "@/components/admin/ui";
import { toast } from "@/components/admin/feedback";
import { shrinkImage } from "./shrinkImage";
import { noReset } from "@/components/noReset";
import { getT, money, type Locale } from "@/lib/i18n";
import { addCashPayment, createPayment, rejectPayment, uploadReceipt, type PayState } from "@/actions/payments";

type C = { id: string; name: string; price: number; months: number };

export function NewPaymentForm({ locale, courses, methods, defaultCourse }: { locale: Locale; courses: C[]; methods: ("CARD" | "CLICK" | "PAYME")[]; defaultCourse?: string }) {
  const t = getT(locale);
  const [state, action, pending] = useActionState<PayState, FormData>(createPayment, {});
  const [cid, setCid] = useState(defaultCourse && courses.some((c) => c.id === defaultCourse) ? defaultCourse : courses[0]?.id);
  const [months, setMonths] = useState(1);
  const [method, setMethod] = useState(methods[0]);
  const c = courses.find((x) => x.id === cid);
  return (
    <form method="post" className="panel" onSubmit={noReset(action)} noValidate>
      <h3>{t("pay_new")}</h3>
      <input type="hidden" name="locale" value={locale} />
      <div className="form-grid">
        <div className="field">
          <label htmlFor="pay-c">{t("pay_course")}</label>
          <select id="pay-c" name="courseId" value={cid} onChange={(e) => { setCid(e.target.value); setMonths(1); }}>
            {courses.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
          </select>
        </div>
        <div className="field">
          <label htmlFor="pay-m">{t("pay_months")}</label>
          <select id="pay-m" name="months" value={months} onChange={(e) => setMonths(Number(e.target.value))}>
            {Array.from({ length: Math.max(1, c?.months ?? 1) }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{t("pay_month_n", n)}</option>)}
          </select>
        </div>
        <fieldset className="field full paymethods">
          <legend className="lbl">{t("pay_method")}</legend>
          {methods.map((m) => (
            <label key={m} className={`paym${method === m ? " on" : ""}`}>
              <input type="radio" name="method" value={m} checked={method === m} onChange={() => setMethod(m)} />
              <span className={`paylogo ${m.toLowerCase()}`} aria-hidden>{m === "CARD" ? "💳" : m === "CLICK" ? "Click" : "Payme"}</span>
              <span>{t(`m_${m}`)}</span>
            </label>
          ))}
        </fieldset>
        <div className="full paysum">
          <span className="muted">{t("pay_amount")}</span>
          <b>{money((c?.price ?? 0) * months, locale)}</b>
        </div>
        {state.error && <div className="err full" role="alert">{state.error}</div>}
        <div className="full"><button className="btn accent" type="submit" disabled={pending || !c}>{t("pay_btn")}</button></div>
      </div>
    </form>
  );
}

export function CopyButton({ text, locale }: { text: string; locale: Locale }) {
  const t = getT(locale);
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className="btn sm ghost"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
        } catch {
          const el = document.createElement("textarea");
          el.value = text;
          document.body.appendChild(el);
          el.select();
          document.execCommand("copy");
          el.remove();
        }
        setDone(true);
        setTimeout(() => setDone(false), 1800);
      }}
    >
      {done ? `✓ ${t("pay_copied")}` : t("pay_copy")}
    </button>
  );
}

export function ReceiptForm({ locale, id, again }: { locale: Locale; id: string; again?: boolean }) {
  const t = getT(locale);
  const [state, action, pending] = useActionState<PayState, FormData>(uploadReceipt, {});
  const [preview, setPreview] = useState<string | null>(null);
  const [shrinking, setShrinking] = useState(false);
  return (
    <form method="post"
      onSubmit={async (e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        const f = fd.get("file");
        if (f instanceof File && f.size) {
          setShrinking(true);
          fd.set("file", await shrinkImage(f));
          setShrinking(false);
        }
        startTransition(() => action(fd));
      }}
      noValidate
      style={{ marginTop: 16 }}
    >
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="id" value={id} />
      <div className="form-grid">
        <div className="field full">
          <label htmlFor="rc-file">{again ? t("pay_reupload") : t("pay_receipt")}</label>
          <input id="rc-file" name="file" type="file" accept="image/png,image/jpeg,image/webp" required onChange={(e) => { const f = e.target.files?.[0]; setPreview(f ? URL.createObjectURL(f) : null); }} />
          <span className="muted" style={{ fontSize: 13 }}>{t("pay_receipt_hint")}</span>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {preview && <img className="receipt" src={preview} alt="" />}
        </div>
        <div className="field full">
          <label htmlFor="rc-note">{t("pay_note")}</label>
          <input id="rc-note" name="note" type="text" maxLength={300} />
        </div>
        {state.error && <div className="err full" role="alert">{state.error}</div>}
        <div className="full"><button className="btn accent" type="submit" disabled={pending || shrinking}>{t("pay_upload")}</button></div>
      </div>
    </form>
  );
}

type Stu = { id: string; name: string; phone: string; phoneText: string; groupIds: string[] };
type Grp = { id: string; name: string; courseId: string | null };

/** Cash payment: pick a group to narrow the list, then search the student by name or phone. */
export function CashForm({ locale, students, courses, groups, onDone }: { locale: Locale; students: Stu[]; courses: C[]; groups: Grp[]; onDone?: () => void }) {
  const t = getT(locale);
  const [state, action, pending] = useActionState<PayState & { ok?: boolean }, FormData>(addCashPayment, {});
  const [gid, setGid] = useState("");
  const [cid, setCid] = useState("");
  const [months, setMonths] = useState(1);
  const [amount, setAmount] = useState("");
  const [touched, setTouched] = useState(false);
  const opts = useMemo(
    () => students.filter((s) => !gid || s.groupIds.includes(gid)).map((s) => ({ id: s.id, label: s.name, sub: s.phoneText, search: s.phone })),
    [students, gid],
  );
  const today = new Date(Date.now() + 5 * 3600e3).toISOString().slice(0, 10);
  const course = courses.find((c) => c.id === cid);
  // The amount follows the course price until the admin types their own.
  useEffect(() => {
    if (!touched) setAmount(course ? String(course.price * months).replace(/\B(?=(\d{3})+(?!\d))/g, " ") : "");
  }, [course, months, touched]);
  useEffect(() => {
    if (state.ok) { toast(t("pay_cash_added")); onDone?.(); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);
  return (
    <form method="post" onSubmit={noReset(action)} noValidate className="cash-form">
      <input type="hidden" name="locale" value={locale} />
      <div className="form-grid">
        <div className="field">
          <label htmlFor="cs-g">{t("pay_pick_group")}</label>
          <select
            id="cs-g"
            value={gid}
            onChange={(e) => {
              const g = groups.find((x) => x.id === e.target.value);
              setGid(e.target.value);
              if (g?.courseId) setCid(g.courseId);
            }}
          >
            <option value="">{t("grp_all")}</option>
            {groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
          </select>
        </div>
        <div className="field">
          <label htmlFor="cs-s">{t("pay_student")} *</label>
          <Combobox id="cs-s" name="studentId" options={opts} locale={locale} placeholder={t("pay_pick_student")} required />
        </div>
        <div className="field">
          <label htmlFor="cs-c">{t("pay_course")}</label>
          <select id="cs-c" name="courseId" value={cid} onChange={(e) => setCid(e.target.value)}>
            <option value="">—</option>
            {courses.map((c) => <option key={c.id} value={c.id}>{c.name} · {money(c.price, locale)}</option>)}
          </select>
        </div>
        <div className="field">
          <label htmlFor="cs-m">{t("pay_months")}</label>
          <input id="cs-m" name="months" type="number" min={1} max={24} value={months} onChange={(e) => setMonths(Math.max(1, Math.min(24, Number(e.target.value) || 1)))} />
        </div>
        <div className="field">
          <label htmlFor="cs-a">{t("pay_amount")} *</label>
          <input id="cs-a" name="amount" type="text" inputMode="numeric" required placeholder="1 400 000" value={amount} onChange={(e) => { setTouched(true); setAmount(e.target.value); }} />
        </div>
        <div className="field">
          <label htmlFor="cs-d">{t("fld_paid_on")}</label>
          <DateInput id="cs-d" name="paidOn" defaultValue={today} max={today} />
        </div>
        <div className="field full"><label htmlFor="cs-n">{t("pay_note")}</label><input id="cs-n" name="note" type="text" maxLength={300} /></div>
        {state.error && <div className="err full" role="alert">{state.error}</div>}
      </div>
      <div className="row end" style={{ marginTop: 14 }}><button className="btn accent" type="submit" disabled={pending}>{t("pay_cash_btn")}</button></div>
    </form>
  );
}

/** "+ Cash payment" button with the form in a modal. */
export function CashButton(props: { locale: Locale; students: Stu[]; courses: C[]; groups: Grp[] }) {
  const t = getT(props.locale);
  const [open, setOpen] = useState(false);
  const router = useRouter();
  return (
    <>
      <button type="button" className="btn sm" onClick={() => setOpen(true)}>+ {t("pay_cash_h")}</button>
      {open && (
        <Modal title={t("pay_cash_h")} onClose={() => setOpen(false)} locale={props.locale} wide>
          <CashForm {...props} onDone={() => { setOpen(false); router.refresh(); }} />
        </Modal>
      )}
    </>
  );
}

export function RejectForm({ id, locale }: { id: string; locale: Locale }) {
  const t = getT(locale);
  const [open, setOpen] = useState(false);
  if (!open) return <button type="button" className="btn sm text" onClick={() => setOpen(true)}>{t("pay_reject")}</button>;
  return (
    <form method="post" action={rejectPayment} className="row" style={{ gap: 6 }}>
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="id" value={id} />
      <input name="reason" type="text" required maxLength={300} placeholder={t("pay_reason")} aria-label={t("pay_reason")} autoFocus style={{ minWidth: 140 }} />
      <button className="btn sm danger" type="submit">{t("pay_reject")}</button>
    </form>
  );
}
