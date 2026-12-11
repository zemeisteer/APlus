import { cache } from "react";
import { db } from "./db";

export const DEFAULT_SETTINGS = {
  id: 1,
  name: "A+ Academy",
  phone: "+998 XX XXX XX XX",
  hours: "09:00 – 18:00",
  address: { uz: "Manzil", en: "Address", ru: "Адрес" },
  announce: { uz: "", en: "", ru: "" },
  showAnnounce: false,
  appCounter: 1000,
  logoId: null as string | null,
  accentColor: "#F5B800",
  inkColor: "#0F1B33",
  payCard: "",
  payCardHolder: "",
  payCardBank: "",
  payNote: {} as Record<string, string>,
};

export const getSettings = cache(async () => {
  const s = await db.settings.findUnique({ where: { id: 1 } });
  return s ?? DEFAULT_SETTINGS;
});
