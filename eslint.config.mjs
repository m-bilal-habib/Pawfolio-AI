import { dirname } from "path";
import { fileURLToPath } from "url";
import { FlatCompat } from "@eslint/eslintrc";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const compat = new FlatCompat({
  baseDirectory: __dirname,
});

const eslintConfig = [
  ...compat.extends("next/core-web-vitals", "next/typescript"),
  {
    ignores: [
      "node_modules/**",
      ".next/**",
      "out/**",
      "build/**",
      "dist/**",
      "mobile/**",
      "public/owner/**",
      "public/clinic-app/**",
      "clinic-app/**",
      "supabase/functions/**",
      "next-env.d.ts",
      // Python ML venv vendored inside the repo root (not JS lint scope);
      // its bundled torch minimised bundles also violate browser lint rules.
      ".venv-ml64/**",
      ".venv/**",
    ],
  },
];

export default eslintConfig;
