import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      // Hash links (/#contact, /#solutions) are plain anchors on purpose: MotionProvider scrolls same-page ones
      // smoothly and routes cross-page ones with router.push, so they never cause a full reload.
      "@next/next/no-html-link-for-pages": "off",
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // The CRM demo is its own app with its own lint config (crm-demo/eslint.config.mjs).
    "crm-demo/**",
  ]),
]);

export default eslintConfig;
