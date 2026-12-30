/** The site's name, address and metadata, read by the root layout, the
 * share card, robots, the sitemap and the homepage. The homepage's own words
 * live in `lib/site/home/`. */

export const SITE = {
  description:
    "Generate and edit images in Node.js or from the CLI. Motif gives you a consistent API and sensible defaults, including which model to use.",
  name: "Motif",
  title: "Motif – One SDK for the best image models",
  /** The canonical address. The site answers on other aliases too; search
   * engines and share cards are pointed here. */
  url: "https://motif-sdk.dev",
} as const;

export const GITHUB_URL = "https://github.com/howells/motif";
export const CHECKER_PATH = "/seamless-texture-checker";
