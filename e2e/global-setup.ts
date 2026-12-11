import { prepareE2eDb } from "../scripts/e2e-db";

export default async function globalSetup() {
  await prepareE2eDb(process.env.E2E_DATABASE_URL!);
}
