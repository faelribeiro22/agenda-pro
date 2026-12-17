import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "../module.js";
import { AuthService } from "../auth/auth.service.js";

const email = process.env.BOOTSTRAP_OWNER_EMAIL?.trim();
const password = process.env.BOOTSTRAP_OWNER_PASSWORD ?? "";
const name = process.env.BOOTSTRAP_OWNER_NAME?.trim() || "Platform Owner";
const force = ["1", "true", "yes"].includes((process.env.BOOTSTRAP_FORCE ?? "").toLowerCase());

if (!email) {
  process.stderr.write("BOOTSTRAP_OWNER_EMAIL is required\n");
  process.exit(1);
}

const app = await NestFactory.createApplicationContext(AppModule, { logger: false });
try {
  const authService = app.get(AuthService);
  const result = await authService.ensurePlatformOwner({ email, password, name, force });
  process.stdout.write(
    `${JSON.stringify({ status: "ok", created: result.created, updated: result.updated, userId: result.userId })}\n`,
  );
} catch (error) {
  process.stderr.write(
    `${JSON.stringify({ status: "error", message: error instanceof Error ? error.message : "unknown error" })}\n`,
  );
  process.exitCode = 1;
} finally {
  await app.close();
}
