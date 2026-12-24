/** The site's name, address and install line, read by the root layout, the
 * share card, robots, the sitemap and the homepage. The homepage's own words
 * live in `lib/site/home/`. */

export const SITE = {
  description:
    "Make and edit pictures from the command line. Name the task; Motif picks the model, shows the price when it's known and saves the file.",
  install: "npm install -g @howells/motif-cli",
  name: "Motif",
  title: "Motif - make and edit pictures from the command line",
  /** The canonical address. The site answers on other aliases too; search
   * engines and share cards are pointed here. */
  url: "https://motif.danielhowells.com",
} as const;

export const GITHUB_URL = "https://github.com/howells/motif";
