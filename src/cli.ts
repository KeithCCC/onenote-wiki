import { loadConfig } from "./config.js";
import { createServices } from "./appFactory.js";
import { logger } from "./logger.js";

const command = process.argv[2];
const config = await loadConfig();
const services = createServices(config);

switch (command) {
  case "auth":
    await services.tokenProvider.primeDeviceCodeAuth();
    logger.info("Microsoft Graph delegated token cache initialized");
    break;
  case "sync": {
    const summary = await services.ingestion.syncOnce();
    console.info(JSON.stringify(summary, null, 2));
    break;
  }
  default:
    console.error("Usage: npm run auth | npm run sync");
    process.exitCode = 1;
}
