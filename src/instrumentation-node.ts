import { appSecret } from "./lib/secrets";

// Refuse to start without real secrets.
try {
  appSecret();
} catch (e) {
  console.error(`Refusing to start: ${(e as Error).message}`);
  process.exit(1);
}
