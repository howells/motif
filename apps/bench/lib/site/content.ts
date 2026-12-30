/** The site's name, address and install line, read by the root layout, the
 * share card, robots, the sitemap and the homepage. The homepage's own words
 * live in `lib/site/home/`. */

export const SITE = {
  description:
    "Generate and edit images with the Motif CLI or Node.js SDK. Preview the fal.ai model, output path and estimated cost when available before you run a task.",
  install: "npm install -g @howells/motif-cli",
  name: "Motif",
  title: "Motif – AI image generation and editing for the CLI and Node.js",
  /** The canonical address. The site answers on other aliases too; search
   * engines and share cards are pointed here. */
  url: "https://motif-sdk.dev",
} as const;

export const GITHUB_URL = "https://github.com/howells/motif";
export const CHECKER_PATH = "/seamless-texture-checker";
