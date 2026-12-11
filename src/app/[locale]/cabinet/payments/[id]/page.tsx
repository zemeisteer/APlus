import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireStudent } from "@/lib/auth";
import { resolveLocale } from "@/lib/locale";
import { fdate, L, money } from "@/lib/i18n";
import { getSettings } from "@/lib/settings";
import { formatCard } from "@/lib/pay/config";
import { CopyButton, ReceiptForm } from "@/components/pay/PayForms";
import { AutoRefresh } from "@/components/pay/AutoRefresh";
import { PayChip } from "@/components/pay/PayChip";
import { cancelMyPayment, continuePayment } from "@/actions/payments";

export const metadata = { robots: { index: false } };

export default async function PaymentPage({ params, searchParams }: { params: Promise<{ locale: string; id: string }>; searchParams: Promise<{ back?: string }> }) {
  const { locale, t } = await resolveLocale(params);
  const { id } = await params;
  const s = await requireStudent(locale);
  const p = await db.payment.findUnique({ where: { id } });
  if (!p || p.studentId !== s.id) notFound();
  const [course, settings] = await Promise.all([p.courseId ? db.course.findUnique({ where: { id: p.courseId } }) : null, getSettings()]);
  const back = (await searchParams).back === "1";
  const note = L(settings.payNote, locale);
  const online = p.method === "CLICK" || p.method === "PAYME";
  return (
    <div className="wrap" style={{ paddingBottom: 70 }}>
      <div className="page-head">
        <div className="ahead" style={{ margin: 0 }}>
          <h2>{t("pay_details", p.number)}</h2>
          <Link className="btn ghost sm" href={`/${locale}/cabinet/payments`}>{t("r_back")}</Link>
        </div>
      </div>
      <div className="chips" style={{ margin: "16px 0" }}>
        <PayChip s={p.status} locale={locale} />
        <span className="chip">{fdate(p.createdAt, locale)}</span>
        {course && <span className="chip">{L(course.name, locale)} · {t("pay_month_n", p.months)}</span>}
        <span className="chip">{t(`m_${p.method}`)}</span>
      </div>
      <div className="panel paybox">
        <div className="paysum big"><span className="muted">{t("pay_amount")}</span><b>{money(p.amount, locale)}</b></div>

        {p.status === "PAID" && <div className="note ok" role="status">{t("pay_paid_txt")}</div>}
        {p.status === "REVIEW" && <div className="note" role="status">{t("pay_review_txt")}</div>}
        {p.status === "REJECTED" && <div className="err" role="alert">{t("pay_rejected_txt", p.adminNote || "—")}</div>}

        {online && p.status === "PENDING" && (
          <>
            {back && p.status === "PENDING" && <AutoRefresh />}
            {back && <div className="note" role="status">{t("pay_back_txt")} <Link href={`/${locale}/cabinet/payments/${p.id}?back=1`}>{t("pay_refresh")}</Link></div>}
            <form action={continuePayment} style={{ marginTop: 14 }}>
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="id" value={p.id} />
              <button className="btn accent" type="submit">{t("pay_continue", p.method === "CLICK" ? "Click" : "Payme")}</button>
            </form>
          </>
        )}

        {p.method === "CARD" && ["PENDING", "REVIEW", "REJECTED"].includes(p.status) && (
          <>
            {p.status !== "REVIEW" && (
              <>
                <h3 style={{ marginTop: 18 }}>{t("pay_card_h")}</h3>
                <p className="muted" style={{ fontSize: 14 }}>{t("pay_card_steps")}</p>
              </>
            )}
            {settings.payCard ? (
              <div className="cardbox">
                <div className="cardline"><span className="muted">{t("pay_card_no")}</span><b className="mono">{formatCard(settings.payCard)}</b><CopyButton text={settings.payCard.replace(/\D/g, "")} locale={locale} /></div>
                {settings.payCardHolder && <div className="cardline"><span className="muted">{t("pay_card_holder")}</span><b>{settings.payCardHolder}</b></div>}
                {settings.payCardBank && <div className="cardline"><span className="muted">Bank</span><b>{settings.payCardBank}</b></div>}
                <div className="cardline"><span className="muted">{t("pay_amount")}</span><b className="mono">{money(p.amount, locale)}</b><CopyButton text={String(p.amount)} locale={locale} /></div>
                {note && <p className="muted" style={{ fontSize: 14, margin: "8px 0 0" }}>{note}</p>}
              </div>
            ) : (
              <p className="muted">{t("pay_none_methods")}</p>
            )}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {p.screenshotId && <img className="receipt" src={`/api/assets/${p.screenshotId}`} alt={t("pay_receipt")} />}
            <ReceiptForm locale={locale} id={p.id} again={!!p.screenshotId} />
          </>
        )}

        {p.status === "PENDING" && (
          <form action={cancelMyPayment} style={{ marginTop: 18 }}>
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="id" value={p.id} />
            <button className="btn sm text" type="submit">{t("pay_cancel")}</button>
          </form>
        )}
      </div>
    </div>
  );
}
