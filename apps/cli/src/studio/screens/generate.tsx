import { ASPECT_RATIOS, DEFAULT_TIER, RESOLUTIONS } from "@howells/motif-sdk";
import type { AspectRatio, Tier } from "@howells/motif-sdk";
import { Box, Text, useInput } from "ink";
import TextInput from "ink-text-input";
import { useState } from "react";

import { findPreset } from "../../utils/presets";
import { ImageSaved } from "../components/image-saved";
import { Select } from "../components/select";
import { Spinner } from "../components/spinner";
import { TIER_OPTIONS } from "../task";
import { useGeneration } from "./use-generation";
import type {
  ConfirmField,
  GenerateScreenProps,
  PostAction,
} from "./use-generation";

const TIERS: readonly Tier[] = TIER_OPTIONS.map(({ tier }) => tier);

/**
 * The presets Studio offers, as ids into the SDK's format table with Studio's
 * own labels. The table supplies each one's aspect and resolution.
 */
const PRESETS = [
  { description: "1:1", key: "square", label: "Square" },
  { description: "16:9", key: "landscape", label: "Landscape" },
  { description: "2:3", key: "portrait", label: "Portrait" },
  { description: "9:16 vertical", key: "story", label: "Story or reel" },
  { description: "21:9 ultra-wide", key: "wide", label: "Cinematic" },
  { description: "2:3, 2K", key: "cover", label: "Book cover" },
  { description: "16:9 social share", key: "og", label: "Social share" },
].map((entry) => {
  const preset = findPreset(entry.key);

  if (preset === undefined) {
    throw new Error(`No format preset named ${entry.key}`);
  }

  return { ...entry, aspect: preset.aspect, resolution: preset.resolution };
});

const POST_ACTIONS: { key: PostAction; label: string; description: string }[] =
  [
    {
      description: "Edit, vary, upscale or remove background",
      key: "edit",
      label: "Edit",
    },
    {
      description: "Same prompt, new settings",
      key: "regenerate",
      label: "Regenerate",
    },
    { description: "Start fresh", key: "new", label: "New prompt" },
    { description: "Back to menu", key: "home", label: "Home" },
  ];

function tierNote(tier: Tier): string {
  return TIER_OPTIONS.find((option) => option.tier === tier)?.note ?? "";
}

function GenerationReview({
  generation,
}: {
  generation: ReturnType<typeof useGeneration>;
}) {
  const {
    aspect,
    closeField,
    confirmField,
    confirmFields,
    confirmIndex,
    planned,
    prompt,
    resolution,
    setAspect,
    setResolution,
    setTier,
    tier,
  } = generation;

  const renderConfirmField = (field: ConfirmField) => {
    if (confirmField === field) {
      if (field === "tier") {
        return (
          <Select
            initialIndex={TIERS.indexOf(tier)}
            items={TIER_OPTIONS.map((option) => ({
              detail: option.note,
              label: option.tier,
            }))}
            labelWidth={10}
            onSelect={(index) => {
              setTier(TIERS[index] ?? tier);
              closeField();
            }}
          />
        );
      }

      if (field === "aspect") {
        return (
          <Select
            initialIndex={ASPECT_RATIOS.indexOf(aspect)}
            items={ASPECT_RATIOS.map((label) => ({ label }))}
            onSelect={(index) => {
              setAspect(ASPECT_RATIOS[index] ?? aspect);
              closeField();
            }}
          />
        );
      }

      return (
        <Select
          initialIndex={RESOLUTIONS.indexOf(resolution)}
          items={RESOLUTIONS.map((label) => ({ label }))}
          onSelect={(index) => {
            setResolution(RESOLUTIONS[index] ?? resolution);
            closeField();
          }}
        />
      );
    }

    const isActive =
      confirmFields[confirmIndex] === field && confirmField === null;

    const labels: Record<ConfirmField, string> = {
      aspect: "Aspect",
      resolution: "Resolution",
      tier: "Tier",
    };

    const values: Record<ConfirmField, string> = {
      aspect,
      resolution,
      tier,
    };

    return (
      <Text>
        {isActive ? "◆ " : "  "}
        {labels[field]}:{" "}
        <Text color={isActive ? "magenta" : "green"}>{values[field]}</Text>
        {field === "tier" && <Text dimColor> · {tierNote(tier)}</Text>}
      </Text>
    );
  };

  return (
    <Box flexDirection="column">
      <Text bold>Review</Text>
      {confirmField && <Text dimColor>esc back</Text>}
      <Box flexDirection="column" marginLeft={2} marginTop={1}>
        <Text>
          {"  "}Prompt:{" "}
          <Text color="cyan">
            {prompt.slice(0, 50)}
            {prompt.length > 50 ? "..." : ""}
          </Text>
        </Text>
        {confirmFields.map((field) => (
          <Box key={field}>{renderConfirmField(field)}</Box>
        ))}
        {"cost" in planned ? (
          <Text>
            {"  "}Cost: <Text color="yellow">{planned.cost}</Text>
          </Text>
        ) : (
          <Text color="red">
            {"  "}Cannot generate: {planned.error}
          </Text>
        )}
      </Box>
      {!confirmField && (
        <Box flexDirection="column" marginTop={1}>
          <Text dimColor>↑↓ select · enter edit</Text>
          <Box>
            <Text bold color="green">
              [y] Generate
            </Text>
            <Text>{"  "}</Text>
            <Text color="red">[n] Cancel</Text>
          </Box>
        </Box>
      )}
    </Box>
  );
}

function AspectGrid({ onChoose }: { onChoose: (choice: AspectRatio) => void }) {
  const [selectedIndex, setSelectedIndex] = useState(0);
  useInput((_input, key) => {
    const cols = 5;
    const total = ASPECT_RATIOS.length;
    const row = Math.floor(selectedIndex / cols);
    const col = selectedIndex % cols;

    if (key.leftArrow) {
      setSelectedIndex((i) => (col > 0 ? i - 1 : i));
    } else if (key.rightArrow) {
      setSelectedIndex((i) => (col < cols - 1 && i < total - 1 ? i + 1 : i));
    } else if (key.upArrow) {
      setSelectedIndex((i) => (row > 0 ? i - cols : i));
    } else if (key.downArrow) {
      const newIndex = selectedIndex + cols;

      if (newIndex < total) {
        setSelectedIndex(newIndex);
      }
    } else if (key.return) {
      const chosen = ASPECT_RATIOS[selectedIndex];

      if (chosen !== undefined) {
        onChoose(chosen);
      }
    }
  });

  return (
    <Box flexDirection="column">
      <Text bold>Aspect ratio</Text>
      <Text dimColor>↑↓←→ navigate · enter select</Text>
      <Box flexDirection="column" marginTop={1}>
        {[0, 1].map((row) => (
          <Box flexDirection="row" key={row}>
            {ASPECT_RATIOS.slice(row * 5, row * 5 + 5).map((a, colIdx) => {
              const i = row * 5 + colIdx;

              return (
                <Box key={a} width={12}>
                  <Text
                    bold={i === selectedIndex}
                    color={i === selectedIndex ? "magenta" : undefined}
                  >
                    {i === selectedIndex ? "◆" : " "}
                    {a.padEnd(6)}
                  </Text>
                </Box>
              );
            })}
          </Box>
        ))}
      </Box>
    </Box>
  );
}

export function GenerateScreen(props: GenerateScreenProps) {
  const generation = useGeneration(props);

  const {
    chooseAspect,
    chooseTier,
    goToConfirm,
    handleDoneAction,
    handlePromptSubmit,
    prompt,
    resolution,
    result,
    setAspect,
    setPrompt,
    setResolution,
    status,
    step,
  } = generation;

  return (
    <Box flexDirection="column">
      {step === "prompt" && (
        <Box flexDirection="column">
          <Text bold>Describe the image</Text>
          <Box marginTop={1}>
            <Text color="magenta">◆ </Text>
            <TextInput
              onChange={setPrompt}
              onSubmit={handlePromptSubmit}
              placeholder="A cat sitting on a windowsill..."
              value={prompt}
            />
          </Box>
        </Box>
      )}

      {step === "preset" && (
        <Box flexDirection="column">
          <Text bold>Format</Text>
          <Text dimColor>↑↓ select · enter choose · tab custom</Text>
          <Box flexDirection="column" marginLeft={1} marginTop={1}>
            <Select
              items={PRESETS.map((preset) => ({
                detail: preset.description,
                label: preset.label,
              }))}
              labelWidth={14}
              onSelect={(index) => {
                const preset = PRESETS[index];

                if (preset !== undefined) {
                  setAspect(preset.aspect);

                  if (preset.resolution) {
                    setResolution(preset.resolution);
                  }

                  goToConfirm("preset");
                }
              }}
            />
          </Box>
        </Box>
      )}

      {step === "tier" && (
        <Box flexDirection="column">
          <Text bold>Speed or quality</Text>
          <Box flexDirection="column" marginLeft={1} marginTop={1}>
            <Select
              items={TIER_OPTIONS.map((option) => ({
                detail: option.note,
                label: option.tier,
              }))}
              labelWidth={10}
              onSelect={(index) => {
                chooseTier(TIERS[index] ?? DEFAULT_TIER);
              }}
            />
          </Box>
        </Box>
      )}

      {step === "aspect" && <AspectGrid onChoose={chooseAspect} />}

      {step === "resolution" && (
        <Box flexDirection="column">
          <Text bold>Resolution</Text>
          <Box flexDirection="column" marginTop={1}>
            <Select
              items={RESOLUTIONS.map((option) => ({ label: option }))}
              onSelect={(index) => {
                setResolution(RESOLUTIONS[index] ?? resolution);
                goToConfirm("resolution");
              }}
            />
          </Box>
        </Box>
      )}

      {step === "confirm" && <GenerationReview generation={generation} />}

      {step === "generating" && (
        <Box>
          <Spinner text={status} />
        </Box>
      )}

      {step === "done" && result && (
        <Box flexDirection="column">
          <ImageSaved result={result} />

          <Box flexDirection="column" marginTop={1}>
            <Text bold>Next</Text>
            <Box flexDirection="column" marginLeft={1}>
              <Select
                items={POST_ACTIONS.map((action) => ({
                  detail: action.description,
                  label: action.label,
                }))}
                labelWidth={14}
                onSelect={(index) => {
                  handleDoneAction(POST_ACTIONS[index]?.key);
                }}
              />
            </Box>
          </Box>
        </Box>
      )}
    </Box>
  );
}
