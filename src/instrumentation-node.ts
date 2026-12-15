import { appSecret } from "./lib/secrets";

// Refuse to start without real secrets.
try {
  appSecret();
} catch (e) {
  console.error(`Refusing to start: ${(e as Error).message}`);
  process.exit(1);
}

// Integration keys saved in the admin panel (encrypted): load them before the first request.
void import("./lib/keys").then((m) => m.loadKeys(true)).catch(() => {});
