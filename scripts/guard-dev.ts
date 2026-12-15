/**
 * Stops wiping commands (db:reset) anywhere but a local development database.
 * Production data is never reset: restore a backup into a new database instead (docs/backups.md).
 */
import "dotenv/config";

const url = process.env.DATABASE_URL || "";
const host = (() => {
  try {
    return new URL(url).hostname;
  } catch {
    return "";
  }
})();
if (process.env.NODE_ENV === "production" || !["localhost", "127.0.0.1", "::1", "db"].includes(host)) {
  console.error(`Refusing: this wipes the database, and "${host || "?"}" is not a local development database.`);
  process.exit(1);
}
