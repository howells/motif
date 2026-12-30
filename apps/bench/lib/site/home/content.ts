import { GITHUB_URL, SITE } from "@/lib/site/content";
import { CHAPTERS } from "@/lib/site/home/chapters";
import {
  CLI_INSTALL,
  docs,
  SDK_INSTALL,
  taskCommand,
} from "@/lib/site/home/commands";
import type { Home, Link } from "@/lib/site/home/types";

/** Every word on the homepage, in page order, as the Paper file "Motif" sets
 * it (desktop and phone homepage artboards). The words follow that file
 * exactly; change them there first. */

const GITHUB: Link = { href: GITHUB_URL, label: "GitHub" };

const STILL_LIFE =
  "Two amber glass bottles, one holding a sprig of dried flowers, and a small brass dish on a walnut shelf against an olive wall, with late sun throwing leaf shadows across it.";

export const HOME: Home = {
  wordmark: SITE.name,

  masthead: {
    docs: { href: docs(), label: "Docs" },
    github: GITHUB,
    label: "Motif",
    menu: "Menu",
  },

  hero: {
    intro:
      "One SDK for the best image models. A consistent API and sensible defaults, including which model to use.",
    install: SDK_INSTALL,
    cli: { href: CLI_INSTALL.docs, label: "Or use the CLI" },
    figure: {
      caption: "Made from one sentence.",
      command: taskCommand(
        "generate",
        'motif "amber bottles and a brass dish on a walnut shelf…"'
      ),
      image: {
        alt: STILL_LIFE,
        height: 1440,
        src: "/demo/showcase/hero.jpg",
        width: 2560,
      },
      phone: {
        caption:
          "Made from one sentence: “amber bottles and a brass dish on a walnut shelf”.",
        image: {
          alt: STILL_LIFE,
          height: 1440,
          src: "/demo/showcase/hero-portrait.jpg",
          width: 1150,
        },
      },
    },
  },

  chapters: CHAPTERS,

  close: {
    line: "Try the CLI.",
    install: CLI_INSTALL,
    links: [
      { href: SDK_INSTALL.docs, label: "Read the SDK guide" },
      { href: docs(), label: "Read the docs" },
      { href: docs("commands"), label: "Browse every task" },
      {
        href: docs("agents"),
        label: "Use it with Claude Code and other agents",
      },
      GITHUB,
    ],
    credit: "Every picture on this page was made or edited with Motif.",
  },
};
