import Link from "next/link";
import { db } from "@/lib/db";
import { resolveLocale } from "@/lib/locale";
import { CourseCard, TeacherCard } from "@/components/cards";
import { Warmup } from "@/components/public/Warmup";

export default async function Home({ params }: { params: Promise<{ locale: string }> }) {
  const { locale, t } = await resolveLocale(params);
  const [courses, teachers, students, attempts, questions, warm] = await Promise.all([
    db.course.findMany({ where: { active: true }, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] }),
    db.teacher.findMany({ where: { active: true }, orderBy: { sortOrder: "asc" }, take: 4 }),
    db.student.count(),
    db.attempt.count({ where: { status: "SUBMITTED" } }),
    db.question.count({ where: { active: true } }),
    db.question.findFirst({ where: { active: true, type: "MCQ", section: "MATH" }, orderBy: { createdAt: "asc" }, select: { id: true, section: true, stem: true, options: true } }),
  ]);
  return (
    <>
      <section className="hero">
        <div className="wrap hero-grid">
          <div>
            <div className="eyebrow">{t("hero_eyebrow")}</div>
            <h1>
              {t("hero_h1a")}
              <span className="mark">{t("hero_h1b")}</span>
            </h1>
            <p className="lead">{t("hero_lead")}</p>
            <div className="row">
              <Link className="btn accent" href={`/${locale}/apply`}>{t("hero_cta1")}</Link>
              <Link className="btn ghost" href={`/${locale}/cabinet`}>{t("hero_cta2")}</Link>
            </div>
          </div>
          <div>{warm && <Warmup q={warm} locale={locale} />}</div>
        </div>
      </section>
      <div className="wrap">
        <div className="stats">
          <div className="stat"><b>{students}</b><span>{t("st_students")}</span></div>
          <div className="stat"><b>{attempts}</b><span>{t("st_attempts")}</span></div>
          <div className="stat"><b>{questions}</b><span>{t("st_questions")}</span></div>
          <div className="stat"><b>{courses.length}</b><span>{t("st_courses")}</span></div>
        </div>
      </div>
      <section className="section">
        <div className="wrap">
          <div className="sec-head"><h2>{t("how_h")}</h2></div>
          <div className="steps">
            {(["1", "2", "3"] as const).map((n) => (
              <div className="step" key={n}>
                <div className="n">0{n}</div>
                <h3>{t(`s${n}t`)}</h3>
                <p>{t(`s${n}d`)}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
      <section className="section alt">
        <div className="wrap">
          <div className="sec-head">
            <h2>{t("courses_h")}</h2>
            <Link className="btn ghost sm" href={`/${locale}/courses`}>{t("see_all")}</Link>
          </div>
          <div className="cards">{courses.map((c) => <CourseCard key={c.id} c={c} locale={locale} />)}</div>
        </div>
      </section>
      <section className="section">
        <div className="wrap">
          <div className="sec-head"><h2>{t("feat_h")}</h2></div>
          <div className="feats">
            {(["1", "2", "3", "4", "5", "6"] as const).map((i) => (
              <div className="feat" key={i}>
                <h3>{t(`f${i}t`)}</h3>
                <p>{t(`f${i}d`)}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
      {teachers.length > 0 && (
        <section className="section alt">
          <div className="wrap">
            <div className="sec-head">
              <h2>{t("tch_h")}</h2>
              <Link className="btn ghost sm" href={`/${locale}/teachers`}>{t("see_all")}</Link>
            </div>
            <div className="cards">{teachers.map((x) => <TeacherCard key={x.id} x={x} locale={locale} />)}</div>
          </div>
        </section>
      )}
      <section className="section">
        <div className="wrap">
          <div className="cta">
            <div>
              <h2>{t("cta_h")}</h2>
              <p>{t("cta_p")}</p>
            </div>
            <div className="row"><Link className="btn accent" href={`/${locale}/apply`}>{t("hero_cta1")}</Link></div>
          </div>
        </div>
      </section>
    </>
  );
}
