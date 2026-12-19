import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

// Unit tests cover the pure domain layer only (no DOM): money, GST, stage rules, approvals, seed data.
export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./", import.meta.url)) } },
  test: { include: ["domain/**/*.test.ts"], environment: "node" },
});
