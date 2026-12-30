import "./looks-and-moods.css";
import { ChapterSection, Headline } from "@/components/home/chapter";
import { CommandLink } from "@/components/home/command";
import { Figure } from "@/components/home/figure";
import { Cell, Grid } from "@/components/home/grid";
import { imageSizes } from "@/components/home/image-sizes";
import {
  LOOK_STRIP_LABEL,
  LOOKS_AND_MOODS,
} from "@/lib/site/home/looks-and-moods";
import { entryWithId } from "@/lib/site/home/lookup";
import type { ImageRef } from "@/lib/site/home/types";

/** A strip picture is as wide as its shape makes it at the strip's height:
 * the `vw` heights in looks-and-moods.css. */
function stripSizes({ height, width }: ImageRef): string {
  const shape = width / height;

  return imageSizes(Math.ceil(27.2 * shape), Math.ceil(53.3 * shape));
}

/** The nine Looks as a strip, each picture whole and all one height, that runs
 * off the right edge and scrolls sideways, then the six Moods of one kitchen, three to a row (two
 * on a phone), then four Shot and Lens plates of one potter, four across (two
 * by two on a phone). The rows sit a chapter head's distance apart. */
export function LooksAndMoods() {
  const looks = entryWithId(LOOKS_AND_MOODS, "looks");
  const moods = entryWithId(LOOKS_AND_MOODS, "moods");
  const camera = entryWithId(LOOKS_AND_MOODS, "camera");

  return (
    <ChapterSection chapter={LOOKS_AND_MOODS}>
      <div className="grid gap-y-(--home-head-gap)">
        <div className="grid gap-y-(--home-text-gap)" id={looks.id}>
          <Grid>
            <Cell desk="bleed" phone="bleed">
              <section
                aria-label={LOOK_STRIP_LABEL}
                className="home-look-strip"
                // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- a scrolling region must take focus for a keyboard to scroll it; Chrome and Firefox focus a scroller with nothing focusable inside, Safari does not
                tabIndex={0}
              >
                {looks.figures.map((figure) => (
                  <Figure
                    crop={{
                      ratio: `${String(figure.image.width)} / ${String(figure.image.height)}`,
                    }}
                    figure={figure}
                    key={figure.image.src}
                    sizes={stripSizes(figure.image)}
                  />
                ))}
              </section>
            </Cell>
          </Grid>
          <Grid>
            <div>
              <CommandLink command={looks.command} />
            </div>
          </Grid>
        </div>
        <div className="grid gap-y-(--home-text-gap)" id={moods.id}>
          <Grid>
            <Headline>{moods.headline}</Headline>
          </Grid>
          <Grid className="gap-y-6 lg:gap-y-12">
            {moods.figures.map((figure, index) => (
              <Figure
                crop={{ phoneRatio: "168 / 128", ratio: "424 / 320" }}
                desk={{ span: 4, start: (index % 3) * 4 + 1 }}
                figure={figure}
                key={figure.image.src}
                phone={{ span: 2, start: (index % 2) * 2 + 1 }}
                sizes={imageSizes(30, 44)}
              />
            ))}
          </Grid>
          <Grid>
            <div>
              <CommandLink command={moods.command} />
            </div>
          </Grid>
        </div>
        <div className="grid gap-y-(--home-text-gap)" id={camera.id}>
          <Grid>
            <Headline>{camera.headline}</Headline>
          </Grid>
          <Grid className="gap-y-6 lg:gap-y-12">
            {camera.figures.map((figure, index) => (
              <Figure
                crop={{ ratio: "3 / 2" }}
                desk={{ span: 3, start: index * 3 + 1 }}
                figure={figure}
                key={figure.image.src}
                phone={{ span: 2, start: (index % 2) * 2 + 1 }}
                sizes={imageSizes(22, 44)}
              />
            ))}
          </Grid>
          <Grid>
            <div>
              <CommandLink command={camera.command} />
            </div>
          </Grid>
        </div>
      </div>
    </ChapterSection>
  );
}
