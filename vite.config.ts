import cloudflare from "@cloudflare/oxlint-config/vite-plus";
import { defineConfig } from "vite-plus";

export default defineConfig({
  lint: {
    extends: [cloudflare],
    env: cloudflare.env,
    ignorePatterns: [...cloudflare.ignorePatterns, "**/routeTree.gen.ts"],
    options: { typeCheck: true },
    jsPlugins: [{ name: "vite-plus", specifier: "vite-plus/oxlint-plugin" }],
    rules: { "no-console": ["error", { allow: ["error"] }] },
  },
  fmt: { ignorePatterns: ["**/routeTree.gen.ts", "**/drizzle/meta/**"] },
  run: { cache: true },
});
