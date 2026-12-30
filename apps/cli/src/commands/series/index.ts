/**
 * Series commands — consistent styling across related images.
 *
 * motif series create "My Series" --from cover.png --style "watercolor..."
 * motif series ref-add "my-series" character.png --tag character
 * motif series gen "my-series" "Luna walks through the forest" --refs character
 * motif series list
 * motif series show "my-series"
 * motif series history "my-series"
 */

import { TIERS } from "@howells/motif-sdk";
import { Command, Option } from "commander";

import { resolveFormat } from "../../utils/output";
import type { EmitOptions } from "../../utils/output";
import { cmdGenerate } from "./gen";
import {
  cmdCreate,
  cmdDelete,
  cmdHistory,
  cmdList,
  cmdRefAdd,
  cmdRefRemove,
  cmdShow,
} from "./manage";
import { cmdRun } from "./run";

export function registerSeries(root: Command): void {
  const program = root
    .command("series")
    .description("Save a style and reference images for a series")
    .option(
      "--format <format>",
      "Choose human, json or ndjson. Defaults to human in a terminal and json when piped."
    )
    .option(
      "--fields <fields>",
      "Select JSON fields by name, separated by commas."
    );

  const emitOpts = (): EmitOptions => {
    const { fields, format } = program.opts<{
      fields?: string;
      format?: string;
    }>();

    return { fields, format: resolveFormat(format), sanitize: true };
  };

  program
    .command("create <name>")
    .description("Create a new series")
    .option("--from <image>", "Initial style reference image")
    .option("--style <prompt>", "Add this style to the start of every prompt")
    .option("--look <id>", "Default look for the series, e.g. editorial")
    .option("--mood <id>", "Default lighting for the series, e.g. overcast")
    .option(
      "-a, --aspect <ratio>",
      "Aspect ratio for the series (defaults to the chosen look’s ratio)"
    )
    .option("-r, --resolution <res>", "Default resolution")
    .action(async (name: string, opts: Parameters<typeof cmdCreate>[1]) => {
      await cmdCreate(name, opts, emitOpts());
    });

  program
    .command("list")
    .description("List all series")
    .action(async () => {
      await cmdList(emitOpts());
    });

  program
    .command("show <slug>")
    .description("Show series details")
    .action(async (slug: string) => {
      await cmdShow(slug, emitOpts());
    });

  program
    .command("ref-add <slug> <image>")
    .description("Add a reference image to a series")
    .option(
      "-t, --tag <tag>",
      "Tag for the reference (e.g. character, location)",
      "style"
    )
    .option("-d, --description <desc>", "Description of the reference")
    .action(
      async (
        slug: string,
        image: string,
        opts: Parameters<typeof cmdRefAdd>[2]
      ) => {
        await cmdRefAdd(slug, image, opts, emitOpts());
      }
    );

  program
    .command("ref-remove <slug> <filename>")
    .description("Remove a reference image from a series")
    .action(async (slug: string, filename: string) => {
      await cmdRefRemove(slug, filename, emitOpts());
    });

  program
    .command("gen <slug> <prompt>")
    .description("Add an image to the series using the saved style")
    .option(
      "--refs <tags>",
      "Choose reference images by tag, separated by commas (default all)"
    )
    .option("-a, --aspect <ratio>", "Aspect ratio (overrides series default)")
    .option("-r, --resolution <res>", "Resolution (overrides series default)")
    .option("-m, --model <model>", "Model (overrides series default)")
    .option("-o, --output <file>", "Output filename")
    .option("-n, --num <count>", "Number of images")
    .option("--look <id>", "Visual style, e.g. editorial")
    .option("--shot <id>", "Framing or camera angle, e.g. low-angle")
    .option("--lens <id>", "Lens, e.g. 85mm")
    .option("--mood <id>", "Lighting, e.g. overcast")
    .option("--no-mood", "Ignore the lighting mood saved for this series")
    .option("--open", "Open the result in a viewer")
    .option(
      "--dry-run",
      "Preview the request and any estimated cost without calling fal"
    )
    .action(
      async (
        slug: string,
        prompt: string,
        opts: Parameters<typeof cmdGenerate>[2]
      ) => {
        await cmdGenerate(slug, prompt, opts, emitOpts());
      }
    );

  program
    .command("run <theme>")
    .description("Generate a series of images from one theme")
    .addOption(
      new Option("-c, --count <n>", "Number of scenes to generate").default(
        "4",
        "4"
      )
    )
    .option("--series <slug>", "Add these images to an existing series")
    .option("--style <prompt>", "Describe the style to use for every image")
    .option(
      "--refs <tags>",
      "Choose reference images by tag, separated by commas"
    )
    .option("-a, --aspect <ratio>", "Aspect ratio")
    .option("-r, --resolution <res>", "Resolution")
    .option("-m, --model <model>", "Choose a generation model by ID")
    .option("--tier <tier>", `Choose a tier (${TIERS.join(", ")})`)
    .option("--look <id>", "Visual style, e.g. editorial")
    .option("--shot <id>", "Framing or camera angle, e.g. low-angle")
    .option("--lens <id>", "Lens, e.g. 85mm")
    .option("--mood <id>", "Lighting, e.g. overcast")
    .option("--no-mood", "Ignore the lighting mood saved for this series")
    .option("--open", "Open the result in a viewer")
    .option(
      "--dry-run",
      "Preview the scenes and estimated cost without calling fal"
    )
    .action(async (theme: string, opts: Parameters<typeof cmdRun>[1]) => {
      await cmdRun(theme, opts, emitOpts());
    });

  program
    .command("history <slug>")
    .description("Show generation history for a series")
    .option("--limit <n>", "Entries per page", "10")
    .option("--offset <n>", "Skip first N entries", "0")
    .action(async (slug: string, opts: Parameters<typeof cmdHistory>[1]) => {
      await cmdHistory(slug, opts, emitOpts());
    });

  program
    .command("delete <slug>")
    .description("Delete a series and all its data")
    .action(async (slug: string) => {
      await cmdDelete(slug, emitOpts());
    });
}
