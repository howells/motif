import type { Metadata } from "next";
import Link from "next/link";

import { Preview } from "@/components/checker/preview";
import { TileCommand } from "@/components/checker/tile-command";
import { Cell, Grid } from "@/components/home/grid";
import { CHECKER_PATH, GITHUB_URL, SITE } from "@/lib/site/content";
import { docs } from "@/lib/site/home/commands";

import "./checker.css";

const title = "Free seamless pattern and texture checker – Motif";

const description =
  "Check a repeating texture or pattern in your browser. Zoom out, centre four corners and mark the seams. No uploads, account or API key needed.";

export const metadata: Metadata = {
  alternates: { canonical: CHECKER_PATH },
  description,
  openGraph: {
    description,
    locale: "en_GB",
    siteName: SITE.name,
    title,
    type: "website",
    url: CHECKER_PATH,
  },
  title,
  twitter: { card: "summary_large_image", description, title },
};

const CAUSES = [
  {
    body: "Follow a shape across a marked edge. If it stops or jumps sideways when you hide the marks, the two sides don’t match.",
    title: "A hard line",
  },
  {
    body: "A photo lit from one side can look even on its own. Zoom out and the difference in brightness shows up as stripes.",
    title: "Bands of light",
  },
  {
    body: "The edges meet, but one stain, knot or bright stone returns in the same place each time. In the sample, follow the orange lichen.",
    title: "A telltale detail",
  },
  {
    body: "Blending can leave a soft strip or a double outline. Look closely where four corners meet, then compare the centre of a tile.",
    title: "A blurred join",
  },
] as const;

function CheckerHeader() {
  return (
    <header>
      <Grid>
        <div className="flex h-14 items-center justify-between lg:h-20">
          <Link className="home-link tc-wordmark" href="/" prefetch={false}>
            Motif
          </Link>
          <nav aria-label="Motif" className="flex items-center gap-8">
            <a className="home-link home-text" href={docs()}>
              Docs
            </a>
            <a className="home-link home-text" href={GITHUB_URL}>
              GitHub
            </a>
          </nav>
        </div>
      </Grid>
    </header>
  );
}

function CheckerPage() {
  return (
    <>
      <CheckerHeader />
      <main>
        <section aria-labelledby="tc-title" className="tc-tool">
          <Grid className="items-end gap-y-2 pt-2 pb-5 lg:pt-4 lg:pb-8">
            <Cell desk={{ span: 7, start: 1 }}>
              <h1 className="home-chapter-title" id="tc-title">
                Seamless texture checker
              </h1>
            </Cell>
            <Cell desk={{ span: 4, start: 9 }}>
              <p className="home-text lg:pb-2">
                Drop or paste a JPG, PNG or WebP to check a pattern for free.
                Your file stays on this device.
              </p>
            </Cell>
          </Grid>

          <Preview />
        </section>
        <section aria-labelledby="tc-why" className="home-chapter">
          <Grid className="home-chapter-head">
            <Cell desk={{ span: 7, start: 1 }}>
              <h2 className="home-chapter-title" id="tc-why">
                Why a join shows
              </h2>
            </Cell>
            <Cell desk={{ span: 4, start: 9 }}>
              <p className="home-text">
                Choose Four corners to bring the seams to the centre. Turn on
                Mark tile edges to find the joins, then hide the lines to judge
                the match.
              </p>
            </Cell>
          </Grid>
          <Grid className="mt-10 gap-y-10 lg:mt-24">
            {CAUSES.map((cause, index) => (
              <Cell
                className="tc-cause"
                desk={{ span: 3, start: 1 + index * 3 }}
                key={cause.title}
              >
                <h3 className="home-headline">{cause.title}</h3>
                <p className="home-text">{cause.body}</p>
              </Cell>
            ))}
          </Grid>
        </section>

        <section
          aria-labelledby="tc-make"
          className="home-chapter home-mount pb-16 lg:pb-32"
        >
          <Grid className="gap-y-12">
            <Cell className="flex flex-col gap-4" desk={{ span: 7, start: 1 }}>
              <h2 className="home-chapter-title" id="tc-make">
                Make one that repeats
              </h2>
              <p className="home-text">
                Use the{" "}
                <a className="underline" href={docs("quickstart")}>
                  Motif CLI
                </a>{" "}
                to make a new texture from a description. This command previews
                the plan and any available price for free.
              </p>
              <TileCommand />
              <p className="home-text text-muted">
                Remove <code>--dry-run</code> to generate the tile with your fal
                credits. Open the saved image here to check the repeat.
              </p>
            </Cell>
            <Cell
              className="flex h-full flex-col justify-end"
              desk={{ span: 4, start: 9 }}
            >
              <ul className="home-links">
                {(
                  [
                    [
                      docs("commands/tile"),
                      "Seamless textures with motif tile",
                    ],
                    [docs("commands/material"), "PBR maps with motif material"],
                    [docs("agents"), "Generate images in Claude Code"],
                  ] as const
                ).map(([href, label]) => (
                  <li key={href}>
                    <a className="home-text" href={href}>
                      <span>{label}</span>
                      <span aria-hidden="true" className="text-muted">
                        ↗
                      </span>
                    </a>
                  </li>
                ))}
              </ul>
            </Cell>
          </Grid>
        </section>
      </main>
    </>
  );
}

export default CheckerPage;
