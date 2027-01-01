import { defineConfig } from "blume";

import { guideTransition } from "./guide-transition";
import { GROUPS } from "./scripts/commands";

const SITE = "https://motif-sdk.dev";
const GITHUB = "https://github.com/howells/motif";

/** The Motif documentation, served from motif-sdk.dev/docs.
 *
 * The main site rewrites /docs/:path* to this project, so every page, asset,
 * sitemap entry and llms.txt link has to sit under /docs. `deployment.base`
 * does that for the whole app. `basePath` alone would move only the pages and
 * leave public/ at the site root, where the rewrite would never reach it. */
export default defineConfig({
  agents: {
    llmsTxt: {
      details: `Use Node.js 22.12 or later. Install the SDK with \`npm install @howells/motif-sdk\` or the CLI with \`npm install -g @howells/motif-cli\`. Add \`--dry-run\` to a CLI command to preview the request and estimated cost for free. When the total is unknown, the CLI returns \`cost: null\`. Check [results and costs](${SITE}/docs/results) for the saved file fields and how to resume a queued request. To inspect a repeating pattern locally, use the [seamless texture checker](${SITE}/seamless-texture-checker).`,
    },
    // The MCP server needs a live endpoint. The skills and Markdown are static.
    mcp: { enabled: false },
    skills: "../../skills",
  },
  deployment: {
    base: "/docs",
    site: SITE,
  },
  description:
    "Motif gives you one API for generating and editing images across models. The Node.js SDK and CLI share the same defaults for model, size and format.",
  feedback: false,
  footer: {
    copyright: "Motif documentation",
    links: [
      { href: GITHUB, label: "GitHub" },
      {
        href: "https://www.npmjs.com/package/@howells/motif-sdk",
        label: "SDK on npm",
      },
      {
        href: "https://www.npmjs.com/package/@howells/motif-cli",
        label: "CLI on npm",
      },
      { href: `${SITE}/docs/llms.txt`, label: "llms.txt" },
    ],
  },
  integrations: [guideTransition],
  logo: { href: SITE, text: "Motif" },
  markdown: { code: { icons: false } },
  navigation: {
    // Plain text links, as the homepage masthead has them. Blume hides header
    // links below `sm`, so the phone header keeps only search and the menu.
    actions: [
      { href: SITE, label: "Home" },
      { href: GITHUB, label: "GitHub" },
    ],
    repo: false,
    // Written out so the order matches the Paper boards: two groups, then
    // three plain pages. The command groups are the same ones the generated
    // pages are written from.
    sidebar: {
      display: "flat",
      items: [
        {
          items: ["/quickstart", "/setup", "/results"],
          label: "Getting started",
        },
        {
          items: [
            "/commands",
            ...GROUPS.map((group) => ({
              collapsed: true,
              display: "group" as const,
              items: group.commands.map((spec) => `/commands/${spec.id}`),
              label: group.name,
            })),
          ],
          label: "Commands",
        },
        "/looks-and-moods",
        "/shots-and-lenses",
        "/agents",
        "/sdk",
      ],
    },
  },
  redirects: [{ from: "/", status: 302, to: "/quickstart" }],
  seo: { rss: { enabled: false } },
  theme: {
    accent: "#1C1B1A",
    action: "#1C1B1A",
    background: "#FAF9F7",
    fonts: {
      body: "inter",
      display: "inter",
      mono: {
        fallback: "mono",
        name: "DM Mono",
        provider: "google",
        weights: [400, 500],
      },
    },
    mode: "light",
    radius: "sm",
    toggle: false,
  },
  title: "Motif documentation",
});
