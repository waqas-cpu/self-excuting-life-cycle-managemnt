import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    globals: false,
    include: ["tests/**/*.spec.ts"],
    environment: "node",
    coverage: {
      provider: "v8",
      reporter: ["text", "html"],
      include: [
        "l0-core/src/**/*.ts",
        "l0-v1-ingestion/src/**/*.ts",
        "l0-v2-normalization/src/**/*.ts",
        "l0-v3-attestation/src/**/*.ts",
        "l0-v4-quality/src/**/*.ts",
        "l0-v5-anchoring/src/**/*.ts",
        "l0-v6-handoff/src/**/*.ts",
      ],
      exclude: ["**/*.spec.ts", "**/dist/**"],
    },
  },
});
