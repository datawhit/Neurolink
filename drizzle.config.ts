import { existsSync, readFileSync } from "node:fs";
import { defineConfig } from "drizzle-kit";

// Load .env.local manually (no dotenv dependency in Sprint 1).
// Migrations use DIRECT_URL — a direct, non-pooled Postgres connection.
if (existsSync(".env.local")) {
  for (const line of readFileSync(".env.local", "utf8").split("\n")) {
    const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (!match) continue;
    const [, key, rawValue] = match;
    if (process.env[key]) continue;
    process.env[key] = rawValue.replace(/^['"]|['"]$/g, "");
  }
}

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/db/schema.ts",
  out: "./drizzle/migrations",
  dbCredentials: {
    // DIRECT_URL is intentionally used here (not the pooled DATABASE_URL):
    // migrations must run over a direct connection.
    url: process.env.DIRECT_URL ?? "",
  },
  strict: true,
  verbose: true,
});
