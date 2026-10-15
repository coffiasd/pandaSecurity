import { defineConfig } from "astro/config";
import tailwindcss from "@tailwindcss/vite";
import mdx from "@astrojs/mdx";
import sitemap from "@astrojs/sitemap";
import icon from "astro-icon";

import fs from "node:fs";
import path from "node:path";

// lastmod for the sitemap: read each post's updatedDate / publishDate from frontmatter.
const buildDate = new Date();
const postDates = {};
const blogDir = path.resolve("./src/content/blog");
for (const file of fs.readdirSync(blogDir)) {
  if (!/\.mdx?$/.test(file)) continue;
  const fm = fs.readFileSync(path.join(blogDir, file), "utf8").match(/^---\n([\s\S]*?)\n---/);
  if (!fm) continue;
  const get = (k) => fm[1].match(new RegExp(`^${k}:\\s*["']?([^"'\\n]+)`, "m"))?.[1];
  const raw = get("updatedDate") ?? get("publishDate");
  const d = raw ? new Date(raw) : null;
  if (d && !isNaN(d)) postDates[file.replace(/\.mdx?$/, "").toLowerCase()] = d;
}

// https://astro.build/config
export default defineConfig({
  // TODO: replace with your production domain — used for canonical URLs, the sitemap & Open Graph tags.
  site: "https://www.panda-security.xyz",
  trailingSlash: "always",
  build: { format: "directory" },
  integrations: [
    mdx(),
    sitemap({
      serialize(item) {
        const m = item.url.match(/\/blog\/([^/]+)\/$/);
        const d = m && postDates[m[1]];
        item.lastmod = (d ?? buildDate).toISOString();
        return item;
      },
    }),
    icon(),
  ],
  vite: {
    plugins: [tailwindcss()],
  },
});
