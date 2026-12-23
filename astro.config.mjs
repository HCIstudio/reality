// @ts-check
import { defineConfig, fontProviders } from "astro/config";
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
  // Downloaded from Google Fonts at build time and served with the site,
  // so visitors' browsers do not contact Google.
  fonts: [
    {
      provider: fontProviders.google(),
      name: "Spectral",
      cssVariable: "--font-spectral",
      weights: [400, 600, 700],
      styles: ["normal", "italic"],
      fallbacks: ["serif"],
    },
    {
      provider: fontProviders.google(),
      name: "Source Sans 3",
      cssVariable: "--font-source-sans",
      weights: [400, 500, 600, 700],
      styles: ["normal", "italic"],
      fallbacks: ["sans-serif"],
    },
  ],
});
