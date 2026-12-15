"use client";
import { useState } from "react";
import { getT, type Locale } from "@/lib/i18n";
import { LoginForm, RegisterForm } from "./AuthForms";

/** Sign in / sign up as two tabs of one card. */
export function AuthTabs({ locale, start }: { locale: Locale; start: "login" | "register" }) {
  const t = getT(locale);
  const [tab, setTab] = useState(start);
  return (
    <div className="auth-card">
      <div className="auth-tabs" role="tablist">
        <button type="button" role="tab" aria-selected={tab === "login"} onClick={() => setTab("login")}>{t("auth_tab_in")}</button>
        <button type="button" role="tab" aria-selected={tab === "register"} onClick={() => setTab("register")}>{t("auth_tab_up")}</button>
      </div>
      <div role="tabpanel">
        {tab === "login" ? <LoginForm locale={locale} /> : <RegisterForm locale={locale} />}
      </div>
      <p className="auth-switch muted">
        {tab === "login" ? t("auth_no_acc") : t("auth_have_acc")}{" "}
        <button type="button" className="linkish" onClick={() => setTab(tab === "login" ? "register" : "login")}>
          {tab === "login" ? t("auth_tab_up") : t("auth_tab_in")}
        </button>
      </p>
    </div>
  );
}
