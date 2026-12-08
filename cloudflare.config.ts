import { defineConfig } from "cf/config";

// Static site: the files in public/ are deployed as assets with `cf deploy public`.
export default defineConfig({
  worker: {
    name: "geos",
    compatibilityDate: "2026-11-10",
    domains: ["geos.joswinjohn.com"],
    observability: { enabled: true },
  },
});
