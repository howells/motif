// The CLI and SDK supply options, model IDs, prices and dry runs.
// The examples, sample files and gallery captions live here.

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
  /** Complete command, including `motif`. */
  readonly args: string;
  /** Actual filenames in public/images/commands, linked on the page and used for dry runs. */
  readonly inputs?: readonly string[];
  /** The short introduction under the Example heading. */
  readonly note: string;
  /** What the command prints, where that is the point of the example. */
  readonly output?: string;
  /** Select fields for an example with a different result shape, such as a series. */
  readonly fields?: readonly string[];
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
   * calls it. The example is the full command. */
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
          note: 'Start with a prompt. To edit [the vase photo](/images/commands/vase.jpg), save `vase.jpg` and try `motif "add a sprig of rosemary" -e vase.jpg --dry-run`. Repeat `-e` to include more references.',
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
        lede: "Create an image from a prompt or edit a photo with `-e`.",
        summary: "Generate an image from a prompt",
      },
      {
        example: {
          args: "motif vary vase.jpg -n 2",
          inputs: ["vase.jpg"],
          note: 'Use `-n 2` for two variations. Omit the filename to vary your last saved image. For an image in your history, Motif can reuse the original prompt and model. To change the prompt, add `--prompt "add dried flowers"`.',
          pictures: [
            before("vase.jpg", "A stone vase on a linen cloth"),
            after("vase-vary.jpg", "The vase filled with dried stems"),
          ],
        },
        headline: "Try a few variations",
        id: "vary",
        lede: "Create variations from a photo or your last saved image.",
        summary: "Make variations of an image",
      },
      {
        example: {
          args: 'motif series run "pottery on a plaster shelf" --count 4',
          note: "Choose a theme and a scene count from 1 to 24. The full preview includes a prompt for each scene.",
          fields: ["count", "estimatedCost"],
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
          inputs: ["label.jpg"],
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
          inputs: ["vase.jpg"],
          note: "Isolate the vase on a transparent background.",
          pictures: [
            before("vase.jpg", "A stone vase on a linen cloth"),
            after("vase-cutout.png", "The vase on a transparent background"),
          ],
        },
        headline: "Remove the background",
        id: "cutout",
        summary: "Cut out the subject of a photo or video",
      },
      {
        example: {
          args: "motif reframe interior.jpg --square",
          inputs: ["interior.jpg"],
          note: "Add space above and below a wide photo with `--square`. For exact sizes, use `--sizes 1080x1080,1200x630`.",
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
          args: "motif upscale upscale-source.jpg --scale 4",
          inputs: ["upscale-source.jpg"],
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
          inputs: ["damaged.jpg"],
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
          inputs: ["living-room.jpg"],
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
          args: "motif restyle interior.jpg --like restyle-reference.jpg",
          inputs: ["interior.jpg", "restyle-reference.jpg"],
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
          args: "motif try-on person.jpg --garment garment.jpg",
          inputs: ["person.jpg", "garment.jpg"],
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
          args: 'motif ask "how many vessels are on the shelf?" apothecary.jpg',
          inputs: ["apothecary.jpg"],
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
          args: 'motif segment "the bowl" apothecary.jpg',
          inputs: ["apothecary.jpg"],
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
          args: "motif map interior.jpg",
          inputs: ["interior.jpg"],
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
          inputs: ["linen.jpg"],
          note: "Extract the base colour and surface detail from a photo of linen. [Check how the texture repeats](https://motif-sdk.dev/seamless-texture-checker) before covering a larger surface.",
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
          inputs: ["vessel.jpg"],
          note: "Motif saves the layers in `vessel-layers/`. The preview shows the pot without the background. To specify the layers, repeat `--layer` three to six times, starting with the background.",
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
        lede: "Separate a photo into transparent layers automatically or describe each layer.",
        summary: "Separate an image into transparent layers",
      },
      {
        example: {
          args: "motif vectorize mark.jpg",
          inputs: ["mark.jpg"],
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
          inputs: ["figure.jpg"],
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
          args: 'motif animate "the light moves across the shelf" apothecary.jpg',
          inputs: ["apothecary.jpg"],
          note: "A five-second clip with audio costs about $0.84 at the default rate. The preview shows one frame of sunlight moving across the shelf.",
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
          note: "Pass `erase` to list the options and output fields for removing an object. Use `motif --describe tasks` to find a command or `motif --describe errors` to look up an error code.",
        },
        headline: "Inspect a command",
        id: "describe",
        summary: "Look up commands, options and output fields as JSON",
      },
      {
        example: {
          args: "motif --last",
          note: "Add `--format json --fields output,model,cost,costBasis` to see the saved path, model ID and cost.",
        },
        headline: "Find your last image",
        id: "last",
        summary: "Check the file path, prompt and cost of your last image",
      },
      {
        example: {
          args: "motif --history --limit 5",
          note: "Show the five most recent saved files. Add `--offset 5` for the next page. See [results and costs](/results#check-past-runs) for totals across pages.",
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
          note: "Run `motif resume` to list pending jobs. Replace the example ID with the `requestId` from that list or from `--async`. See [how to resume a request](/results#resume-a-queued-request).",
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
