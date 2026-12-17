"use client";
import { useActionState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { getT, type Locale } from "@/lib/i18n";
import { updateMyProfile, type FormState } from "@/actions/admin";
import { noReset } from "@/components/noReset";
import { toast } from "./feedback";

/** Name and email of the signed-in staff member. */
export function ProfileForm({ locale, name, email }: { locale: Locale; name: string; email: string }) {
  const t = getT(locale);
  const router = useRouter();
  const [state, action, pending] = useActionState<FormState, FormData>(updateMyProfile, {});
  useEffect(() => {
    if (state.ok) { toast(state.ok); router.refresh(); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);
  return (
    <form method="post" onSubmit={noReset(action)} noValidate>
      <input type="hidden" name="locale" value={locale} />
      <div className="form-grid">
        <div className="field full">
          <label htmlFor="pf-name">{t("fld_name")}</label>
          <input id="pf-name" name="name" defaultValue={name} required autoComplete="name" />
        </div>
        <div className="field full">
          <label htmlFor="pf-email">{t("fld_email")}</label>
          <input id="pf-email" name="email" type="email" defaultValue={email} required autoComplete="email" />
        </div>
        {state.error && <div className="err full" role="alert">{state.error}</div>}
        <div className="full"><button className="btn" type="submit" disabled={pending}>{t("save")}</button></div>
      </div>
    </form>
  );
}
