import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "../module.js";
import { SeedService } from "../database/seed.service.js";

try {
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: false,
    abortOnError: false,
  });
  try {
    const seed = app.get(SeedService);
    const summary = await seed.run();
    process.stdout.write(`${JSON.stringify({ status: "seeded", ...summary })}\n`);
  } finally {
    await app.close();
  }
} catch (error) {
  process.stderr.write(
    `${JSON.stringify({ status: "error", message: error instanceof Error ? error.message : String(error), stack: error instanceof Error ? error.stack : undefined })}\n`,
  );
  process.exitCode = 1;
}
