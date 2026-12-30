import "./hero.css";
import { CommandLink } from "@/components/home/command";
import { Responsive } from "@/components/home/figure";
import { Cell, Grid } from "@/components/home/grid";
import { imageSizes } from "@/components/home/image-sizes";
import { Plate } from "@/components/home/plate";
import type { CustomProperties } from "@/components/home/span";
import { HOME } from "@/lib/site/home/content";

const { hero, wordmark } = HOME;

/** A word drawn letter by letter so each can rise in turn, and read out
 * whole. */
function Letters({ word }: { readonly word: string }) {
  return (
    <>
      <span className="sr-only">{word}</span>
      <span aria-hidden="true" className="home-letters">
        {Array.from(word, (letter, index) => {
          const style: CustomProperties = { "--i": String(index) };

          return (
            // oxlint-disable-next-line react/no-array-index-key -- a fixed word: a letter's place is its identity
            <span key={index} style={style}>
              {letter}
            </span>
          );
        })}
      </span>
    </>
  );
}

/** The wordmark, the intro and the SDK and CLI links, then the still
 * life full width with the sentence that made it. On a phone the picture is
 * a portrait crop that runs edge to edge, and its caption quotes the
 * sentence instead of showing the command. */
export function Hero() {
  const { figure } = hero;

  return (
    <section aria-labelledby="home-title" className="home-hero">
      <Grid className="items-end gap-y-4 pt-2 pb-12 lg:pt-4">
        <Cell desk={{ span: 8, start: 1 }}>
          <h1 className="home-wordmark" id="home-title">
            <Letters word={wordmark} />
          </h1>
        </Cell>
        <Cell
          className="home-hero-words flex flex-col gap-4"
          desk={{ span: 4, start: 9 }}
        >
          <p className="home-text text-balance">{hero.intro}</p>
          <div className="flex flex-col items-start gap-6 lg:flex-row lg:flex-wrap lg:items-baseline">
            <CommandLink command={hero.install} />
            <a className="home-link home-text -my-2.5" href={hero.cli.href}>
              {hero.cli.label}
            </a>
          </div>
        </Cell>
      </Grid>
      <figure>
        <Grid>
          <Cell phone="bleed">
            <Plate
              crop={{ phoneRatio: "390 / 488", ratio: "1320 / 744" }}
              eager
              image={figure.image}
              phone={figure.phone?.image}
              sizes={imageSizes(92, 100)}
            />
          </Cell>
        </Grid>
        <figcaption>
          <Grid className="pt-2 lg:pt-4">
            <Cell desk={{ span: 6, start: 1 }}>
              <p className="home-text text-muted text-balance">
                <Responsive
                  desk={figure.caption}
                  phone={figure.phone?.caption}
                />
              </p>
            </Cell>
            <Cell className="hidden lg:block" desk={{ span: 6, start: 7 }}>
              <CommandLink command={figure.command} />
            </Cell>
          </Grid>
        </figcaption>
      </figure>
    </section>
  );
}
