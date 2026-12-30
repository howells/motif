import type { AspectRatio } from "./types";

// oxlint-disable-next-line no-control-regex -- intentionally matches control characters for prompt sanitization
const CONTROL_CHAR_REGEX = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;
const TRAILING_PERIODS_REGEX = /\.+$/;

/**
 * Creative direction fields applied to prompts in Motif's canonical order.
 *
 * A look sets the overall register of the image, a shot where the camera
 * stands, a lens how it sees, and a mood the light. The order matters because
 * clauses are appended in that order, for stable dry runs, tests, and history.
 */
export type CreativeField = "look" | "shot" | "lens" | "mood";

/**
 * Selected creative option ids keyed by direction field.
 *
 * Values must match option ids from `CREATIVE_TAXONOMY`; unknown ids throw a
 * `CreativeOptionError` before any fal request body is built.
 */
export type CreativeDirection = Partial<Record<CreativeField, string>>;

/** A single selectable creative direction option exposed to CLI and MCP schemas. */
export interface CreativeOption {
  /** Prompt sentence appended when this option is selected. */
  clause: string;
  /** Human-facing explanation used in schema metadata and generated docs. */
  description: string;
  /** Stable machine id accepted by `CreativeDirection`. */
  id: string;
  /** Short display label for UIs and schema enum descriptions. */
  label: string;
}

/**
 * A house look: a creative option that also carries the aspect ratio and
 * model it was tuned for. Callers apply these only when the user named none.
 */
export interface LookOption extends CreativeOption {
  /** Default aspect ratio, e.g. `"3:2"`. */
  aspect: AspectRatio;
  /**
   * Default lens or depth-of-field wording appended when the caller passes no
   * `lens`. Omitted automatically when a `lens` is chosen so the two never fight.
   */
  defaultLens?: string;
  /**
   * Default camera distance or angle wording appended when the caller passes no
   * `shot`. Omitted automatically when a `shot` is chosen so the two never fight.
   */
  defaultShot?: string;
  /**
   * Closing exclusions sentence (e.g. `"No text, no logos, no people"`), always
   * appended after any shot, lens and mood so camera and light clauses stay
   * with the positive description.
   */
  exclusions?: string;
  /**
   * Marks a look still being tuned. It works, but its text and defaults may
   * change more than the others.
   */
  experimental?: boolean;
  /** Default generation Model id, e.g. `"banana3"`. */
  model: string;
  /**
   * Whether camera and light options (`shot`, `lens`, `mood`) may be combined
   * with this look. Flat looks (surfaces, paintings, illustrations, studio
   * objects) carry their own framing and light and refuse them.
   */
  photographic: boolean;
}

/** Structured details returned when a creative direction id is not recognized or incompatible. */
export interface CreativeOptionErrorDetails {
  availableIds: string[];
  code: "INVALID_OPTION";
  field: CreativeField;
  /** Present when a flat look refused one or more camera/light fields. */
  incompatibleFields?: CreativeField[];
  value: string;
}

/**
 * Error thrown when prompt enrichment receives an unknown creative option id
 * or a flat look paired with camera or light fields.
 *
 * The extra fields make CLI and agent callers able to show field-specific
 * recovery hints without parsing the error message.
 */
export class CreativeOptionError
  extends Error
  implements CreativeOptionErrorDetails
{
  readonly availableIds: string[];
  readonly code = "INVALID_OPTION";
  readonly field: CreativeField;
  readonly incompatibleFields?: CreativeField[];
  readonly value: string;

  constructor(
    details: Omit<CreativeOptionErrorDetails, "code">,
    message = `Unknown creative ${details.field}: ${details.value}. Available: ${details.availableIds.join(", ")}`
  ) {
    super(message);
    this.name = "CreativeOptionError";
    this.availableIds = details.availableIds;
    this.field = details.field;

    if (details.incompatibleFields !== undefined) {
      this.incompatibleFields = details.incompatibleFields;
    }

    this.value = details.value;
  }
}

/** Canonical creative field order used for prompt enrichment and schema output. */
export const CREATIVE_FIELDS = [
  "look",
  "shot",
  "lens",
  "mood",
] as const satisfies readonly CreativeField[];

/**
 * Built-in creative direction catalogue: nine house looks, six shots, five
 * lenses and six light moods. Shots and lenses use photographers' terms.
 *
 * Each option carries the exact prompt sentence appended when it is selected.
 * Looks also carry the aspect ratio and model they were tuned for. The five
 * photographic looks come first, then the four flat ones.
 */
export const CREATIVE_TAXONOMY = {
  look: [
    {
      aspect: "1:1",
      clause:
        "Editorial photograph in the register of Atelier Ellis, Aman hotels, Kinfolk magazine and Aesop, pigment-rich mineral colour on named matte surfaces, quiet composition with generous negative space, shot on film with fine grain, restrained and materially rich",
      defaultLens: "shallow depth of field",
      description:
        "Quiet, materially rich editorial photography for brand and mood imagery.",
      exclusions: "No text, no logos, no people",
      id: "editorial",
      label: "Quiet editorial",
      model: "banana3",
      photographic: true,
    },
    {
      aspect: "1:1",
      clause:
        "Editorial still life in the register of Aesop and Kinfolk, on a warm bone plaster ground, chalky unglazed surfaces in muted mineral colour, a long soft shadow, generous empty space, shot on film with fine grain, restrained and materially rich",
      description:
        "Objects and products on a plaster ground, for product and editorial still life.",
      exclusions: "No text, no logos, no people",
      id: "still-life",
      label: "Editorial still life",
      model: "muse-image-2",
      photographic: true,
    },
    {
      aspect: "3:2",
      clause:
        "Editorial photograph of a real, contemporary home, soft limewash or panelling in warm off-white, veined marble, dark-stained oak, bronze and sheer linen, curved upholstery beside vintage pieces in cane or worn leather, one bold piece of art, ceramics and books in use, a few well-chosen things and room to breathe, soft indirect daylight, natural colour, shot on film with fine grain",
      defaultLens: "shot on a 35mm lens",
      defaultShot: "shot square-on at eye level",
      description:
        "Calm, tailored rooms in marble, dark oak and linen, for interior scenes.",
      exclusions: "No text, no logos, no people",
      id: "interior",
      label: "Interior",
      model: "banana3",
      photographic: true,
    },
    {
      aspect: "4:5",
      clause:
        "Architectural photograph in the register of House & Garden and Kinfolk, a considered house with its garden and setting, pale render, stone or timber meeting precise detailing, clipped planting, soft warm daylight and long shadow, generous negative space, immaculate and calm, shot on film with fine grain",
      defaultShot: "the building seen from outside at editorial distance",
      description:
        "Buildings and their settings from outside, for architecture, property and place.",
      exclusions: "No text, no logos, no people",
      id: "architectural",
      label: "Architectural exterior",
      model: "banana3",
      photographic: true,
    },
    {
      aspect: "1:1",
      clause:
        "Editorial documentary portrait in the register of Kinfolk, muted warm palette, unposed against a plain plaster or linen ground, plain clothing with no logos, soft natural light, shot on film with fine grain",
      defaultShot: "framed waist-up",
      description:
        "Natural, unposed documentary portraits of people. Pair with a mood for the light.",
      exclusions: "No text",
      id: "portrait",
      label: "Documentary portrait",
      model: "muse-image-2",
      photographic: true,
    },
    {
      aspect: "1:1",
      clause:
        "A single matte object centred with generous empty space, soft diffused studio light, minimal and quiet in the register of Aesop, one committed muted mineral colour on a plain ground",
      description:
        "One object in one colour on a clean ground, for icons and simple product shots.",
      exclusions: "No text, no logos, no people",
      id: "object",
      label: "Studio object",
      model: "banana3",
      photographic: false,
    },
    {
      aspect: "1:1",
      clause:
        "Straight-on orthographic photograph of the surface filling the entire frame edge to edge, even shadowless studio light, crisp macro texture, colour-accurate and quietly material",
      description:
        "Flat, edge-to-edge surface photographs, for textures, backgrounds and material swatches.",
      exclusions: "No text, no logos",
      id: "surface",
      label: "Flat surface",
      model: "muse-image-2",
      photographic: false,
    },
    {
      aspect: "3:2",
      clause:
        "Painted abstraction filling the frame edge to edge, mineral pigment and chalk gesso on coarse natural linen, two or three confident gestures, warm ivory, oatmeal, putty and soft charcoal, flat diffuse reproduction light",
      description:
        "Painted abstraction edge to edge, for wall art, heroes and calm backgrounds.",
      exclusions: "No text",
      id: "abstract",
      label: "Painted abstract",
      model: "muse-image-2",
      photographic: false,
    },
    {
      aspect: "1:1",
      clause:
        "Stylised editorial illustration in the register of Kinfolk, colour laid as flat planes in a warm muted palette of ivory, putty, sage and charcoal, fine hand-drawn line with a gentle gouache wash, generous empty space, clearly a drawing rather than a photograph",
      description:
        "Line and gouache illustration of any subject, for drawn editorial imagery.",
      exclusions: "No text, no logos",
      experimental: true,
      id: "illustration",
      label: "Editorial illustration",
      model: "muse-image-2",
      photographic: false,
    },
  ],
  shot: [
    {
      clause: "close-up, the subject filling the frame",
      description: "The subject fills the frame.",
      id: "close-up",
      label: "Close-up",
    },
    {
      clause: "full shot, the whole subject in frame with space around it",
      description: "The whole subject, with space around it.",
      id: "full",
      label: "Full shot",
    },
    {
      clause: "wide shot, the subject small within its setting",
      description: "The subject small within its setting.",
      id: "wide",
      label: "Wide shot",
    },
    {
      clause: "low-angle shot from near the ground, looking up at the subject",
      description: "From near the ground, looking up.",
      id: "low-angle",
      label: "Low angle",
    },
    {
      clause: "high angle, the camera above the subject looking down",
      description: "From above, looking down.",
      id: "high-angle",
      label: "High angle",
    },
    {
      clause: "overhead, shot straight down from directly above",
      description: "Straight down from directly above.",
      id: "overhead",
      label: "Overhead",
    },
  ],
  lens: [
    {
      clause:
        "shot on a 24mm wide-angle lens, expansive perspective, everything in focus",
      description: "Wide angle: more of the scene, stretched perspective.",
      id: "24mm",
      label: "24mm",
    },
    {
      clause: "shot on a 35mm lens, natural documentary perspective",
      description: "Natural, documentary perspective.",
      id: "35mm",
      label: "35mm",
    },
    {
      clause:
        "shot on an 85mm lens, compressed perspective, shallow depth of field, soft background",
      description: "Compressed, with a soft background.",
      id: "85mm",
      label: "85mm",
    },
    {
      clause:
        "shot on a 135mm f/1.8 telephoto lens, strong telephoto compression, extremely shallow depth of field, background completely dissolved into smooth bokeh",
      description: "Telephoto: flat perspective, background melted into bokeh.",
      id: "135mm",
      label: "135mm",
    },
    {
      clause:
        "extreme macro photograph centimetres from the surface, fine texture filling the frame, razor-thin plane of focus with everything else dissolved into blur",
      description: "Extreme close detail filling the frame, razor-thin focus.",
      id: "macro",
      label: "Macro",
    },
  ],
  mood: [
    {
      clause:
        "soft natural daylight from a window out of frame, gentle falloff into the corners, low contrast, even diffused light with soft, held highlights",
      description: "Soft, even daylight from a window. The safe default.",
      id: "window",
      label: "Window light",
    },
    {
      clause: "early morning light through tall glazing, cool and clear",
      description: "Cool, clear early morning light.",
      id: "dawn",
      label: "Dawn",
    },
    {
      clause:
        "low raking daylight from the left, long soft shadows that reveal texture",
      description: "Low side light that brings out surface texture.",
      id: "raking",
      label: "Raking light",
    },
    {
      clause:
        "overcast afternoon with rain on a tall window, soft even grey light",
      description: "Soft grey light on a rainy afternoon.",
      id: "overcast",
      label: "Overcast",
    },
    {
      clause:
        "evening, warm practical lamps around 2400K, candles and a lit fire, cosy and warm, never gloomy",
      description: "Warm evening light from lamps, candles and a fire.",
      id: "lamplit",
      label: "Lamplit evening",
    },
    {
      clause: "night, one warm low practical light, deep shadow, candlelit",
      description: "Dark night scene lit by one warm low light.",
      id: "nocturne",
      label: "Nocturne",
    },
  ],
} as const satisfies {
  lens: readonly CreativeOption[];
  look: readonly LookOption[];
  mood: readonly CreativeOption[];
  shot: readonly CreativeOption[];
};

/** Every house look, in catalogue order. */
export const LOOKS: readonly LookOption[] = CREATIVE_TAXONOMY.look;

/** Stable id of a house look, e.g. `"interior"`. */
export type LookId = (typeof CREATIVE_TAXONOMY.look)[number]["id"];

/** Stable id of a shot, e.g. `"low-angle"`. */
export type ShotId = (typeof CREATIVE_TAXONOMY.shot)[number]["id"];

/** Stable id of a lens, e.g. `"85mm"`. */
export type LensId = (typeof CREATIVE_TAXONOMY.lens)[number]["id"];

/** Stable id of a light mood, e.g. `"overcast"`. */
export type MoodId = (typeof CREATIVE_TAXONOMY.mood)[number]["id"];

/**
 * Look up a house look by id.
 *
 * Returns `undefined` for unknown ids; `enrichPrompt` is the validating path
 * and throws `CreativeOptionError` for the same input.
 */
export function getLook(id: string): LookOption | undefined {
  return LOOKS.find((look) => look.id === id);
}

/** Result of applying creative direction to a base prompt. */
export interface CreativePromptResult {
  /** Sanitized user prompt before Motif adds creative clauses. */
  basePrompt: string;
  creative: {
    /** Clauses appended to the prompt, de-duplicated in canonical field order. */
    clauses: string[];
    /** Validated option ids that were applied. */
    selected: CreativeDirection;
  };
  /** Final prompt sent to fal after creative enrichment. */
  prompt: string;
}

/** Input for Motif's prompt enrichment step. */
export interface EnrichPromptOptions {
  /** Optional selected creative option ids. */
  creative?: CreativeDirection;
  /** User-authored prompt before Motif normalization and enrichment. */
  prompt: string;
}

/**
 * Remove control characters and surrounding whitespace from a prompt.
 *
 * Newline style is normalized to `\n`; other text content is left unchanged.
 */
export function sanitizePrompt(prompt: string): string {
  return prompt
    .replaceAll(CONTROL_CHAR_REGEX, "")
    .replaceAll("\r\n", "\n")
    .trim();
}

/**
 * Join prompt parts as sentences, `"A. B. C."`: each part is trimmed, loses
 * any trailing period and gets a capital first letter, and no period doubles.
 */
function joinSentences(parts: readonly string[]): string {
  const sentences = parts.map((part) => {
    const sentence = part.trim().replace(TRAILING_PERIODS_REGEX, "");

    return sentence.charAt(0).toUpperCase() + sentence.slice(1);
  });

  return `${sentences.join(". ")}.`;
}

/** Camera and light fields refused by flat looks (`photographic: false`). */
const PHOTOGRAPHIC_ONLY_FIELDS = [
  "shot",
  "lens",
  "mood",
] as const satisfies readonly CreativeField[];

function joinList(items: readonly string[], conjunction: "and" | "or"): string {
  if (items.length <= 1) {
    return items[0] ?? "";
  }

  if (items.length === 2) {
    return `${items[0]} ${conjunction} ${items[1]}`;
  }

  return `${items.slice(0, -1).join(", ")} ${conjunction} ${items.at(-1)}`;
}

/**
 * Validate a creative direction and return its clauses in canonical order.
 *
 * Throws `CreativeOptionError` for an unknown id, and for any camera or light
 * field (`shot`, `lens`, `mood`) paired with a flat look (`photographic: false`);
 * that error is on `field: "look"` with `value` set to the flat look id,
 * `availableIds` listing the photographic looks, and `incompatibleFields`
 * listing every forbidden field passed. When a photographic look defines
 * `defaultShot` or `defaultLens`, each is appended only when the caller did not
 * choose a `shot` or `lens` of their own. Camera and light fields with no look
 * are valid. Empty-string ids are treated as unset.
 */
export function validateCreativeDirection(
  creative: CreativeDirection | undefined
): CreativePromptResult["creative"] {
  const selected: CreativeDirection = {};
  const chosenClauses: Partial<Record<CreativeField, string>> = {};

  for (const field of CREATIVE_FIELDS) {
    const optionId = creative?.[field];

    if (optionId === undefined || optionId === "") {
      continue;
    }

    const fieldOptions: readonly CreativeOption[] = CREATIVE_TAXONOMY[field];
    const option = fieldOptions.find((candidate) => candidate.id === optionId);

    if (!option) {
      throw new CreativeOptionError({
        availableIds: fieldOptions.map((candidate) => candidate.id),
        field,
        value: optionId,
      });
    }

    selected[field] = option.id;
    chosenClauses[field] = option.clause;
  }

  const look = selected.look === undefined ? undefined : getLook(selected.look);

  if (look && !look.photographic) {
    const forbidden = PHOTOGRAPHIC_ONLY_FIELDS.filter(
      (field) => selected[field] !== undefined
    );

    if (forbidden.length > 0) {
      const photographicLooks = LOOKS.flatMap((candidate) =>
        candidate.photographic ? [candidate.id] : []
      );

      throw new CreativeOptionError(
        {
          availableIds: photographicLooks,
          field: "look",
          incompatibleFields: forbidden,
          value: look.id,
        },
        `The ${look.id} look is flat and takes no ${joinList(forbidden, "or")}. Drop ${joinList(forbidden, "and")}, or use a photographic look: ${photographicLooks.join(", ")}`
      );
    }
  }

  const ordered = [
    chosenClauses.look,
    chosenClauses.shot ?? look?.defaultShot,
    chosenClauses.lens ?? look?.defaultLens,
    chosenClauses.mood,
    look?.exclusions,
  ];

  const clauses: string[] = [];

  for (const clause of ordered) {
    if (clause !== undefined && !clauses.includes(clause)) {
      clauses.push(clause);
    }
  }

  return { clauses, selected };
}

/**
 * Append selected creative direction clauses to a prompt as sentences.
 *
 * Options are validated by `validateCreativeDirection` and applied in
 * `CREATIVE_FIELDS` order (look, shot, lens, mood). The base prompt comes first; each
 * part loses any trailing period and gets a capital first letter, then they
 * are joined with `". "` and closed with a period. With no clauses the sanitized prompt is returned unchanged.
 */
export function enrichPrompt(
  options: EnrichPromptOptions
): CreativePromptResult {
  const basePrompt = sanitizePrompt(options.prompt);
  const { clauses, selected } = validateCreativeDirection(options.creative);

  return {
    basePrompt,
    creative: {
      clauses,
      selected,
    },
    prompt: clauses.length
      ? joinSentences([basePrompt, ...clauses].filter((part) => part !== ""))
      : basePrompt,
  };
}
