import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import tsconfigPaths from "vite-tsconfig-paths";

export default defineConfig({
  plugins: [tsconfigPaths(), react()],
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./vitest.setup.ts"],
    include: ["src/**/*.test.{ts,tsx}"],
    css: false,
    // Component suites with real user-event + MSW round-trips: generous ceilings so CI load never flakes them.
    testTimeout: 20_000,
    env: { API_URL: "http://api.test/api/v1" },
    coverage: {
      provider: "v8",
      reporter: ["text-summary", "json-summary", "html", "lcov"],
      // Unit/component gate: logic, components, hooks, the BFF route handlers and middleware.
      // RSC pages (`app/**/page.tsx`, layouts) are exercised by Playwright against a real build.
      include: ["src/**/*.{ts,tsx}"],
      exclude: [
        "src/**/*.test.{ts,tsx}",
        "src/test/**",
        "src/mocks/**",
        "src/lib/api/schema.gen.ts",
        "src/app/**/{page,layout,loading,error,not-found,global-error,template,default}.tsx",
        "src/app/{robots,sitemap}.ts",
        "src/**/*.d.ts",
      ],
      thresholds: { lines: 95, statements: 95, functions: 84, branches: 85 },
    },
  },
});
