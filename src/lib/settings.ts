import { cache } from "react";
import { unstable_cache } from "next/cache";
import { db } from "./db";

export const SETTINGS_TAG = "settings";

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
  tagline: {} as Record<string, string>,
  email: "",
  telegram: "",
  instagram: "",
};

/** Read on every page: cached on the server, refreshed when an admin saves settings (and after 5 minutes at the latest). */
const loadSettings = unstable_cache(
  async () => (await db.settings.findUnique({ where: { id: 1 } })) ?? DEFAULT_SETTINGS,
  ["settings"],
  { tags: [SETTINGS_TAG], revalidate: 300 },
);

export const getSettings = cache(() => loadSettings());
