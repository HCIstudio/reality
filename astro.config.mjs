// @ts-check
import { defineConfig } from "astro/config";
import mdx from "@astrojs/mdx";
import sitemap from "@astrojs/sitemap";

// Served from https://hcistudio.github.io/reality/ by default.
// For another host or path (e.g. a custom domain at the root), set SITE_URL and
// BASE_PATH, either locally or as repository variables for the deploy workflow.
export default defineConfig({
  site: process.env.SITE_URL || "https://hcistudio.github.io",
  base: process.env.BASE_PATH || "/reality",
  trailingSlash: "always",
  integrations: [mdx(), sitemap()],
});
