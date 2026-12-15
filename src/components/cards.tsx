import Link from "next/link";
import { getT, L, money, schedule, type Locale } from "@/lib/i18n";

export type CourseRow = { id: string; name: unknown; desc: unknown; target: string; months: number; days: number[]; time: string; price: number; seats: number };
export type TeacherRow = {
  id: string; name: string; role: string; years: number; satScore: number; hue: number; photoId?: string | null; students?: number;
  subjects?: string[]; position?: string; rwScore?: number; mathScore?: number;
};

export function CourseCard({ c, locale }: { c: CourseRow; locale: Locale }) {
  const t = getT(locale);
  const full = c.seats <= 0;
  const low = c.seats > 0 && c.seats <= 3;
  return (
    <article className="card">
      <div className="chips">
        {full ? <span className="chip bad">{t("full")}</span> : low ? <span className="chip warn">{t("seats_low")}</span> : null}
        <span className="chip">{c.target}</span>
      </div>
      <h3>{L(c.name, locale)}</h3>
      <p className="muted">{L(c.desc, locale)}</p>
      <dl className="facts">
        <dt>{t("co_dur")}</dt>
        <dd>{t("months", c.months)}</dd>
        <dt>{t("co_sched")}</dt>
        <dd>{schedule(c.days, c.time, locale)}</dd>
        <dt>{t("co_seats")}</dt>
        <dd>{c.seats}</dd>
      </dl>
      <div className="price">
        <b>{money(c.price, locale)}</b>
        <span>{t("mo")}</span>
      </div>
      {full ? (
        <button className="btn" disabled>{t("co_enroll")}</button>
      ) : (
        <Link className="btn" href={`/${locale}/apply?course=${c.id}`}>{t("co_enroll")}</Link>
      )}
    </article>
  );
}

export function TeacherCard({ x, locale }: { x: TeacherRow; locale: Locale }) {
  const t = getT(locale);
  const ini = x.name.split(" ").map((p) => p[0]).join("").slice(0, 2);
  return (
    <article className="card">
      <div className="tcard">
        {x.photoId ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img className="avatar photo" src={`/api/assets/${x.photoId}`} alt="" width={56} height={56} loading="lazy" />
        ) : (
          <div className="avatar" style={{ background: `hsl(${x.hue} 80% 76%)` }}>{ini}</div>
        )}
        <div>
          <h3 style={{ fontSize: 17 }}>{x.name}</h3>
          <div className="chips" style={{ marginTop: 6 }}>
            {x.position && x.position !== "teacher" && <span className="chip warn">{t(`pos_${x.position}` as "pos_teacher")}</span>}
            {(x.subjects?.length ? x.subjects : [x.role]).map((s) => <span key={s} className="chip">{t(`role_${s}` as "role_rw")}</span>)}
          </div>
        </div>
      </div>
      <p className="muted" style={{ fontSize: 14 }}>
        {t("exp", x.years)}
        <br />
        {x.rwScore && x.mathScore ? t("sat_split", x.satScore, x.rwScore, x.mathScore) : x.satScore ? t("sat_sc", x.satScore) : null}
        {!!x.students && (<><br />{t("tch_students_n", x.students)}</>)}
      </p>
    </article>
  );
}

export function Bars({ items, max, cls, suffix }: { items: [string, number][]; max: number; cls?: string; suffix?: string }) {
  return (
    <>
      {items.map(([label, v]) => (
        <div className="hbar" key={label}>
          <span>{label}</span>
          <div className="track">
            <i className={cls} style={{ width: `${max ? ((v / max) * 100).toFixed(1) : 0}%` }} />
          </div>
          <span>{v}{suffix}</span>
        </div>
      ))}
    </>
  );
}
