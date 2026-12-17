import "reflect-metadata";
import { APP_CONFIG } from "./config/config.js";
import type { AppConfig } from "./config/config.js";
import { AppLogger } from "./common/logger.js";
import { createApiApplication } from "./bootstrap.js";

const app = await createApiApplication();
const config = app.get<AppConfig>(APP_CONFIG);
const logger = app.get(AppLogger);

await app.listen(config.port);
logger.info("api_started", { port: config.port });
