/**
 * What the command pages say that the CLI itself does not: how the commands
 * are grouped, the plain headline each page leads with, the one-line wording
 * the Paper boards settled on, and one worked example per command with the images that show it.
 *
 * Everything else on a command page (synopsis, options, Models, prices, the
 * dry run) is read from `motif --describe` and the SDK by `generate-commands.ts`, so
 * nothing here can drift from what the tool does. This file contains only the
 * words and pictures that no schema carries.
 */

export interface Picture {
  readonly alt: string;
  readonly caption: string;
  /** A file under `public/images/commands`. */
  readonly file: string;
  /** Show every picture in the group at this ratio (`"1400 / 781"`), cropping
   * the rare pair that differs by a few pixels. Leave unset to show each
   * picture whole. */
  readonly ratio?: string;
}

export interface Example {
  /** What you type after `motif`, as the page shows it. */
  readonly args: string;
  /** Files the command names, mapped to the picture they stand in for, so the
   * dry run has real inputs to read. Keys are the names `args` uses. */
  readonly inputs?: Readonly<Record<string, string>>;
  /** The short introduction under the Example heading. */
  readonly note: string;
  /** What the command prints, where that is the point of the example. */
  readonly output?: string;
  /** Show only these keys of the dry run, through `jq`, where the command has
   * no `--fields` and the whole plan would fill the page. */
  readonly pick?: readonly string[];
  readonly pictures?: readonly Picture[];
}

export interface CommandSpec {
  /** Why the page shows no generated dry run, in a sentence, for a command
   * whose dry run needs something the page cannot make. */
  readonly dryRunNote?: string;
  readonly example: Example;
  /** The page's title: the job in plain words, sentence case, no full stop.
   * Where the homepage has a headline for the Task these are its words; the
   * breadcrumb, sidebar and pagination keep the command id. */
  readonly headline: string;
  readonly id: string;
  /** The lede, where the board words it differently from the index line. */
  readonly lede?: string;
  /** For a command with subcommands: the one whose synopsis and options lead
   * the page. */
  readonly leads?: string;
  /** The line on the All commands page, from the Paper board. Leave it out
   * where the CLI's own description says the same. */
  readonly summary?: string;
  /** The CLI has no `--describe` entry for it: it is interactive, and no agent
   * calls it. The page shows the example as its synopsis. */
  readonly undescribed?: true;
}

export interface GroupSpec {
  readonly commands: readonly CommandSpec[];
  readonly folder: string;
  readonly name: string;
}

const before = (file: string, alt: string): Picture => ({
  alt,
  caption: "Before",
  file,
});

const after = (file: string, alt: string): Picture => ({
  alt,
  caption: "After",
  file,
});

export const GROUPS: readonly GroupSpec[] = [
  {
    commands: [
      {
        example: {
          args: 'motif "amber bottles and a brass dish on a walnut shelf"',
          note: "For a specific model, use `--model`. To include reference photos, add `-e` before each filename.",
          pictures: [
            {
              alt: "Two amber glass bottles, one holding dried flowers, and a small brass dish on a walnut shelf, with low sun across a green wall",
              caption: "Result",
              file: "hero.jpg",
            },
          ],
        },
        headline: "Generate an image",
        id: "generate",
        lede: "Let Motif choose a model based on your settings or pick one yourself.",
        summary: "Generate an image from a prompt",
      },
      {
        example: {
          args: "motif vary vase.jpg -n 2",
          inputs: { "vase.jpg": "vase.jpg" },
          note: 'Use `-n 2` for two variations. For a specific change, try `--prompt "add dried flowers"`.',
          pictures: [
            before("vase.jpg", "A stone vase on a linen cloth"),
            after("vase-vary.jpg", "The same vase with dried stems in it"),
          ],
        },
        headline: "Try a few variations",
        id: "vary",
        lede: "Leave out the filename to use the last image you made with Motif.",
        summary: "Make variations of an image",
      },
      {
        example: {
          args: 'motif series run "pottery on a plaster shelf" --count 4',
          note: "Generate four images of pottery on a plaster shelf. Change `--count` to adjust the size of the series.",
          pick: ["count", "estimatedCost"],
          pictures: [
            {
              alt: "The first image in a set of pottery on a plaster shelf",
              caption: "First",
              file: "series-1.jpg",
            },
            {
              alt: "The second image in the same set",
              caption: "Second",
              file: "series-2.jpg",
            },
          ],
        },
        headline: "Create a series",
        id: "series",
        leads: "run",
        summary: "Make a set of images in the same style",
      },
    ],
    folder: "make",
    name: "Make",
  },
  {
    commands: [
      {
        example: {
          args: "motif erase --text label.jpg",
          inputs: { "label.jpg": "label.jpg" },
          note: "Remove the lettering from the card and keep the paper texture.",
          pictures: [
            {
              ...before(
                "label.jpg",
                "A paper card printed with the name Salvage and Co on a plaster ground"
              ),
              ratio: "1400 / 781",
            },
            after(
              "label-erased.jpg",
              "The same card, blank, with its shadow and edges unchanged"
            ),
          ],
        },
        headline: "Remove an object",
        id: "erase",
        lede: "Erase an object or text and fill in the background.",
        summary: "Remove objects or text from a photo",
      },
      {
        example: {
          args: "motif cutout vase.jpg",
          inputs: { "vase.jpg": "vase.jpg" },
          note: "Isolate the vase on a transparent background.",
          pictures: [
            before("vase.jpg", "A stone vase on a linen cloth"),
            after("vase-cutout.png", "The vase alone on a transparent ground"),
          ],
        },
        headline: "Remove the background",
        id: "cutout",
        summary: "Cut out the subject of a photo or video",
      },
      {
        example: {
          args: "motif reframe room.jpg --square",
          inputs: { "room.jpg": "interior.jpg" },
          note: "Use `--square` to turn a wide photo into a square without cropping the sides.",
          pictures: [
            before("interior.jpg", "A bright room in a wide frame"),
            after(
              "interior-reframed.jpg",
              "The same room extended to a square"
            ),
          ],
        },
        headline: "Extend the frame",
        id: "reframe",
        lede: "Change the aspect ratio without cropping the original image.",
        summary: "Extend an image to a new aspect ratio",
      },
      {
        example: {
          args: "motif upscale small.jpg --scale 4",
          inputs: { "small.jpg": "upscale-source.jpg" },
          note: "With `--scale 4`, a photo 360 pixels wide becomes 1,440 pixels wide.",
          pictures: [
            before(
              "upscale-source.jpg",
              "A small photograph of a ribbed vessel on a plinth"
            ),
            after(
              "upscale-result.jpg",
              "The same photograph enlarged four times"
            ),
          ],
        },
        headline: "Upscale an image",
        id: "upscale",
        lede: "Scale both dimensions by the same amount to keep the original aspect ratio.",
        summary: "Increase image resolution",
      },
      {
        example: {
          args: "motif restore damaged.jpg",
          inputs: { "damaged.jpg": "damaged.jpg" },
          note: "Sharpen a blurry photo of a green jug.",
          pictures: [
            before(
              "damaged.jpg",
              "A blurred photograph of a green jug on a shelf"
            ),
            after("restored.jpg", "The same photograph, sharp again"),
          ],
        },
        headline: "Restore a photo",
        id: "restore",
        lede: "Reduce blur and noise, repair damage and bring back faded colours.",
        summary: "Restore faded, damaged or blurry photos",
      },
      {
        example: {
          args: 'motif relight living-room.jpg "early evening, the lamp on and glowing warm, blue dusk outside"',
          inputs: { "living-room.jpg": "living-room.jpg" },
          note: "Turn on the lamp and change the time of day to dusk.",
          pictures: [
            before(
              "living-room.jpg",
              "A panelled living room in flat daylight"
            ),
            after("relit.jpg", "The same living room at dusk, lit by its lamp"),
          ],
        },
        headline: "Change the lighting",
        id: "relight",
        summary: "Set the lighting with a prompt or mood",
      },
      {
        example: {
          args: "motif restyle room.jpg --like reference.jpg",
          inputs: {
            "reference.jpg": "restyle-reference.jpg",
            "room.jpg": "interior.jpg",
          },
          note: "Pass an ink and watercolour sketch as the style reference with `--like`.",
          pictures: [
            before(
              "interior.jpg",
              "A sunlit room with a wooden bench and vases"
            ),
            {
              alt: "An ink and watercolour drawing of a kitchen",
              caption: "Reference",
              file: "restyle-reference.jpg",
            },
            after(
              "restyle-room.jpg",
              "The room redrawn in the reference's style"
            ),
          ],
        },
        headline: "Match a style",
        id: "restyle",
        lede: "Use a second image as a guide for colour and texture.",
        summary: "Apply the style of a reference image",
      },
      {
        example: {
          args: "motif try-on person.jpg --garment jacket.jpg",
          inputs: {
            "jacket.jpg": "garment.jpg",
            "person.jpg": "person.jpg",
          },
          note: "Start with a portrait. Use `--garment` for the photo of the jacket.",
          pictures: [
            before(
              "person.jpg",
              "A woman in a white T-shirt and linen trousers"
            ),
            {
              alt: "A rust-coloured chore jacket photographed flat",
              caption: "Garment",
              file: "garment.jpg",
            },
            after("dressed.jpg", "The person wearing the rust jacket"),
          ],
        },
        headline: "Try on clothes",
        id: "try-on",
        lede: "Combine a portrait with a product photo to preview an outfit.",
        summary: "Preview clothing on a person",
      },
    ],
    folder: "edit",
    name: "Edit",
  },
  {
    commands: [
      {
        example: {
          args: 'motif ask "how many vessels are on the shelf?" shelf.jpg',
          inputs: { "shelf.jpg": "apothecary.jpg" },
          note: "Put the question before the filename.",
          output: "Three bottles, one bowl.",
          pictures: [
            {
              alt: "Three amber glass bottles and a white bowl on a stone shelf",
              caption: "The image",
              file: "apothecary.jpg",
            },
          ],
        },
        headline: "Ask about an image",
        id: "ask",
        lede: "Count objects, read a label or get alt text for a photo.",
        summary: "Get a caption, a count or an answer",
      },
      {
        example: {
          args: 'motif segment "the bowl" shelf.jpg',
          inputs: { "shelf.jpg": "apothecary.jpg" },
          note: "Cut out the white bowl without drawing a mask.",
          pictures: [
            before(
              "apothecary.jpg",
              "Three amber bottles and a white bowl on a shelf"
            ),
            after("bowl.png", "The white bowl cut out on its own"),
          ],
        },
        headline: "Select an object",
        id: "segment",
        summary: "Mask an object by name",
      },
      {
        example: {
          args: "motif map room.jpg",
          inputs: { "room.jpg": "interior.jpg" },
          note: "By default, `motif map` produces a depth map. Lighter areas are closer to the camera.",
          pictures: [
            before("interior.jpg", "A bright room"),
            after("interior-depth.jpg", "A depth map of the same room"),
          ],
        },
        headline: "Generate depth, pose and edge maps",
        id: "map",
        lede: "Use these maps to guide the composition or pose in a new image.",
        summary: "Generate depth, edge, normal or pose maps",
      },
    ],
    folder: "analyse",
    name: "Analyse",
  },
  {
    commands: [
      {
        example: {
          args: "motif material linen.jpg",
          inputs: { "linen.jpg": "linen.jpg" },
          note: "This is the base colour map from a photo of linen. [Check how the texture repeats](https://motif-sdk.dev/seamless-texture-checker) before covering a larger surface.",
          pictures: [
            before("linen.jpg", "A flat photograph of woven linen"),
            after("linen-basecolor.jpg", "The base colour map of the linen"),
          ],
        },
        headline: "Create a 3D material",
        id: "material",
        summary: "Generate PBR maps from a surface photo",
      },
      {
        example: {
          args: 'motif tile "a seamless limestone wall"',
          note: "Generate a limestone wall texture, then [check for seams](https://motif-sdk.dev/seamless-texture-checker) across several tiles.",
          pictures: [
            {
              alt: "A limestone wall texture that tiles",
              caption: "Result",
              file: "tile.jpg",
            },
          ],
        },
        headline: "Make a seamless texture",
        id: "tile",
        lede: "Create a pattern that repeats without visible seams.",
        summary: "Generate a repeating texture",
      },
      {
        example: {
          args: "motif layers vessel.jpg",
          inputs: { "vessel.jpg": "vessel.jpg" },
          note: "The pot, plinth and background each get a separate layer. The preview shows the pot on its own.",
          pictures: [
            before(
              "vessel.jpg",
              "A ribbed vessel on a stone plinth against a warm wall"
            ),
            {
              alt: "The vessel alone on a transparent ground",
              caption: "One layer",
              file: "layer-pot.png",
            },
          ],
        },
        headline: "Split an image into layers",
        id: "layers",
        lede: "Describe which parts of a scene you want on separate layers.",
        summary: "Separate an image into transparent layers",
      },
      {
        example: {
          args: "motif vectorize mark.jpg",
          inputs: { "mark.jpg": "mark.jpg" },
          note: "Trace the sprig and circle as editable SVG paths.",
          pictures: [
            before(
              "mark.jpg",
              "A sprig inside a ring, printed in olive on paper"
            ),
            after("mark.svg", "The mark traced to a vector file"),
          ],
        },
        headline: "Convert to SVG",
        id: "vectorize",
        summary: "Trace an image as vector paths",
      },
      {
        example: {
          args: "motif mesh figure.jpg --rig",
          inputs: { "figure.jpg": "figure.jpg" },
          note: "Add `--rig` to give the figure a skeleton for posing and animation.",
          pictures: [
            before("figure.jpg", "A person in linen standing in an empty room"),
            after("figure-rigged.png", "The rigged 3D mesh"),
          ],
        },
        headline: "Build a 3D model",
        id: "mesh",
        lede: "Generate a textured 3D mesh from a photo, with an optional rig for animation.",
        summary: "Turn a photo into a textured 3D mesh",
      },
      {
        example: {
          args: 'motif animate "the light moves across the shelf" shelf.jpg',
          inputs: { "shelf.jpg": "apothecary.jpg" },
          note: "Sunlight moves across the shelf for five seconds. The preview shows a single frame from the video.",
          pictures: [
            before("apothecary.jpg", "The still image of the shelf"),
            after("apothecary-poster.jpg", "A frame from the video"),
          ],
        },
        headline: "Animate a photo",
        id: "animate",
        lede: "Describe what should move and choose the duration in seconds.",
        summary: "Turn an image into a video",
      },
      {
        example: {
          args: "motif sheet looks/*.jpg --cols 3 -o sheet.png",
          note: "Use `--cols 3` to arrange nine images in a 3 × 3 grid. The files stay on your computer.",
          pictures: [
            {
              alt: "Nine images in a grid, each captioned",
              caption: "Result",
              file: "sheet.jpg",
            },
          ],
        },
        headline: "Make a contact sheet",
        id: "sheet",
        summary: "Arrange images in a labelled grid",
      },
    ],
    folder: "materials-and-files",
    name: "Materials and files",
  },
  {
    commands: [
      {
        example: {
          args: "motif studio",
          note: "Use the arrow keys to choose Generate, Edit, Gallery or Settings, then press Enter. Opening Studio is free. Generating or editing an image uses fal credits.",
        },
        headline: "Open Motif Studio",
        id: "studio",
        summary: "Generate, edit and browse images in your terminal",
        undescribed: true,
      },
      {
        example: {
          args: "motif --describe erase --format json",
          note: "Pass `erase` to list the options and output fields for removing an object.",
        },
        headline: "Inspect a command",
        id: "describe",
        summary: "Look up commands, options and output fields as JSON",
      },
      {
        example: {
          args: "motif --last",
          note: "Add `--format json` to see the full prompt and model ID.",
        },
        headline: "Find your last image",
        id: "last",
        summary: "Check the file path, prompt and cost of your last image",
      },
      {
        example: {
          args: "motif --history --limit 5",
          note: "Show the five most recent entries. Add `--offset 5` for the next five.",
        },
        headline: "Check your history and costs",
        id: "history",
        summary: "Review past requests, saved files and costs",
      },
      {
        dryRunNote:
          "Add `--dry-run` to check the original command and output path without contacting fal. Use `--status` to check progress on fal.",
        example: {
          args: "motif resume 8f2a1c3e-91d4-4b6a-a7f0-52c19e7d3b04",
          note: "Replace the example ID with the request ID from `--async` or an error message. To list pending requests, run `motif resume` without an ID.",
        },
        headline: "Resume an interrupted request",
        id: "resume",
        lede: "Retrieve a queued result without paying for a second run.",
        summary: "Check a queued request or retrieve the result",
      },
    ],
    folder: "terminal",
    name: "Terminal",
  },
];
