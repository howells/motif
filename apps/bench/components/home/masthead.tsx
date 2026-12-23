import { Grid } from "@/components/home/grid";
import { MobileMenu } from "@/components/home/mobile-menu";
import { HOME } from "@/lib/site/home/content";
import type { Link as LinkContent } from "@/lib/site/home/types";

const { chapters, masthead } = HOME;

/** The chapters the masthead links to, in page order. */
const CHAPTER_LINKS: readonly LinkContent[] = chapters.flatMap((chapter) =>
  chapter.nav === undefined
    ? []
    : [{ href: `#${chapter.id}`, label: chapter.nav }]
);

function Links({ links }: { readonly links: readonly LinkContent[] }) {
  return links.map((link) => (
    <a className="home-link home-text" href={link.href} key={link.href}>
      {link.label}
    </a>
  ));
}

/** The way around, on the right. The name is the hero's, directly below, so
 * it isn't repeated here. On desktop every link is in the row; on a phone the
 * row keeps Docs and the rest open from a menu. */
export function Masthead() {
  return (
    <header className="relative">
      <Grid>
        <div className="flex h-14 items-center justify-end lg:h-20">
          <nav
            aria-label={masthead.label}
            className="hidden items-center gap-8 lg:flex"
          >
            <Links links={[...CHAPTER_LINKS, masthead.docs, masthead.github]} />
          </nav>
          <div className="flex items-center gap-4 lg:hidden">
            <a className="home-link home-text" href={masthead.docs.href}>
              {masthead.docs.label}
            </a>
            <MobileMenu
              label={masthead.label}
              links={[...CHAPTER_LINKS, masthead.github]}
              menuLabel={masthead.menu}
            />
          </div>
        </div>
      </Grid>
    </header>
  );
}
