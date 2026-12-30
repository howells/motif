import { basename, resolve } from "node:path";

import { DEFAULT_TIER } from "@howells/motif-sdk";
import type { TaskInput, Tier } from "@howells/motif-sdk";
import { Box, Text, useInput } from "ink";
import TextInput from "ink-text-input";
import { useCallback, useMemo, useState } from "react";

import type { MotifConfig } from "../../utils/config";
import { motifClient } from "../../utils/motif-client";
import { ImageSaved } from "../components/image-saved";
import { Select } from "../components/select";
import { Spinner } from "../components/spinner";
import {
  OPERATIONS,
  outputPathFor,
  promptLabelFor,
  STATUS_FOR_MODE,
  TASK_FOR_MODE,
} from "../edit-modes";
import type { Mode } from "../edit-modes";
import { planCost, runTask, saveRun, TIER_OPTIONS, tierMatters } from "../task";
import type { RunResult } from "../task";
import { EditSourcePicker } from "./edit-source";
import { useEditSource } from "./use-edit-source";

type Step =
  | "select"
  | "operation"
  | "prompt"
  | "scale"
  | "tier"
  | "confirm"
  | "processing"
  | "done";

const CONFIRM_ACTION: Record<Mode, string> = {
  edit: "Apply edit",
  rmbg: "Remove background",
  upscale: "Upscale",
  variations: "Make variation",
};

interface EditReviewProps {
  mode: Mode;
  planned: ReturnType<typeof planCost> | null;
  prompt: string;
  scale: number;
  showTier: boolean;
  source: { fromHistory: boolean; prompt: string };
  tier: Tier;
}

function EditReview({
  mode,
  planned,
  prompt,
  scale,
  showTier,
  source,
  tier,
}: EditReviewProps) {
  return (
    <Box flexDirection="column">
      <Text bold>Review</Text>
      <Box flexDirection="column" marginLeft={2} marginTop={1}>
        {mode === "edit" && (
          <Text>
            Edit:{" "}
            <Text color="cyan">
              {prompt.slice(0, 40)}
              {prompt.length > 40 ? "..." : ""}
            </Text>
          </Text>
        )}
        {mode === "variations" && (
          <Text>
            {source.fromHistory ? "Prompt: " : "Variation of "}
            <Text color="cyan">{source.prompt.slice(0, 40)}</Text>
          </Text>
        )}
        {mode === "upscale" && (
          <>
            <Text>
              Scale: <Text color="cyan">{scale}x</Text>
            </Text>
            {showTier && (
              <Text>
                Tier: <Text color="green">{tier}</Text>
              </Text>
            )}
          </>
        )}
        {mode === "rmbg" && <Text>Remove the background</Text>}
        {planned === null && <Text dimColor>Checking cost...</Text>}
        {planned !== null && "cost" in planned && (
          <Text>
            Cost: <Text color="yellow">{planned.cost}</Text>
          </Text>
        )}
        {planned !== null && "error" in planned && (
          <Text color="red">Cannot run this: {planned.error}</Text>
        )}
      </Box>
      <Box marginTop={1}>
        <Text bold color="green">
          [y] {CONFIRM_ACTION[mode]}
        </Text>
        <Text>{"  "}</Text>
        <Text color="red">[n] Back</Text>
      </Box>
    </Box>
  );
}

interface EditScreenProps {
  config: MotifConfig;
  onBack: () => void;
  onComplete: () => void;
  onError: (err: Error) => void;
  skipToOperation?: boolean;
}

function useEdit({
  config,
  onBack,
  onComplete,
  onError,
  skipToOperation = false,
}: EditScreenProps) {
  const [step, setStep] = useState<Step>("select");
  const [mode, setMode] = useState<Mode | null>(null);
  const [prompt, setPrompt] = useState("");
  const [scale, setScale] = useState(2);
  const [tier, setTier] = useState<Tier>(DEFAULT_TIER);
  const client = useMemo(() => motifClient(config), [config]);
  const activeTask = mode === null ? "upscale" : TASK_FOR_MODE[mode];

  const showTier = useMemo(
    () => tierMatters(config, activeTask, { source: "image" }),
    [config, activeTask]
  );

  const [status, setStatus] = useState("");
  const [result, setResult] = useState<RunResult | null>(null);

  const selection = useEditSource(config, onError, skipToOperation, setStep);
  const { getSourceImage, handleSelectInput, image } = selection;

  const proceedFromOperation = (selectedMode: Mode) => {
    setMode(selectedMode);

    if (selectedMode === "edit") {
      setStep("prompt");
    } else if (selectedMode === "variations") {
      const source = getSourceImage();

      if (source !== null) {
        setPrompt(source.prompt);
      }

      setStep("confirm");
    } else if (selectedMode === "upscale") {
      setStep("scale");
    } else if (selectedMode === "rmbg") {
      setStep("confirm");
    }
  };

  const handleEscape = () => {
    if (step === "processing") {
      return;
    }

    if (step === "done") {
      onComplete();
    } else if (step === "select") {
      onBack();
    } else if (step === "operation") {
      setStep("select");
    } else {
      setStep("operation");
    }
  };

  const handleScaleInput = (key: {
    upArrow?: boolean;
    downArrow?: boolean;
    return?: boolean;
  }) => {
    if (key.upArrow === true && scale < 8) {
      setScale((current) => Math.min(8, current + 1));
    } else if (key.downArrow === true && scale > 1) {
      setScale((current) => Math.max(1, current - 1));
    } else if (key.return === true) {
      setStep(showTier ? "tier" : "confirm");
    }
  };

  const taskInput = useCallback(
    (
      src: NonNullable<ReturnType<typeof getSourceImage>>,
      img: string,
      activeMode: Mode
    ): TaskInput => {
      if (activeMode === "edit") {
        return { prompt, references: [img] };
      }

      if (activeMode === "variations") {
        return src.fromHistory
          ? { image: img, prompt: src.prompt }
          : { image: img };
      }

      if (activeMode === "upscale") {
        return { image: img, scale, ...(showTier && { tier }) };
      }

      return { image: img };
    },
    [prompt, scale, showTier, tier]
  );

  const runProcess = async () => {
    const source = getSourceImage();

    if (source === null || mode === null || image === null) {
      return;
    }

    setStep("processing");

    try {
      setStatus(STATUS_FOR_MODE[mode]);

      const output = await runTask(
        client,
        TASK_FOR_MODE[mode],
        taskInput(source, image, mode)
      );

      setStatus("Saving...");
      setResult(
        await saveRun(output, outputPathFor(source.output, mode), {
          aspect: source.aspect,
          editedFrom: resolve(source.output),
          prompt: promptLabelFor(mode, { edit: prompt, source: source.prompt }),
          resolution: source.resolution,
        })
      );

      setStep("done");
    } catch (error) {
      onError(error instanceof Error ? error : new Error(String(error)));
      setStep("confirm");
    }
  };

  const source = step === "select" ? null : getSourceImage();

  const planned: { cost: string } | { error: string } | null =
    step !== "confirm" || source === null || mode === null || image === null
      ? null
      : planCost(client, TASK_FOR_MODE[mode], taskInput(source, image, mode));

  const handleConfirmInput = (input: string, key: { return?: boolean }) => {
    if (
      (key.return === true || input === "y") &&
      planned !== null &&
      "cost" in planned
    ) {
      // Fire-and-forget: useInput handlers cannot be async; runProcess drives its
      // own status/error UI and calls onError on failure.
      void runProcess();
    } else if (input === "n") {
      setStep("operation");
    }
  };

  useInput((input, key) => {
    if (key.escape) {
      handleEscape();

      return;
    }

    if (step === "select") {
      handleSelectInput(input, key);
    } else if (step === "scale") {
      handleScaleInput(key);
    } else if (step === "confirm") {
      handleConfirmInput(input, key);
    } else if (step === "done" && key.return) {
      onComplete();
    }
  });

  const handlePromptSubmit = (value: string) => {
    if (value.trim()) {
      setPrompt(value.trim());
      setStep("confirm");
    }
  };

  const chooseTier = (index: number) => {
    setTier(TIER_OPTIONS[index]?.tier ?? DEFAULT_TIER);
    setStep("confirm");
  };

  return {
    chooseTier,
    handlePromptSubmit,
    mode,
    planned,
    proceedFromOperation,
    prompt,
    result,
    scale,
    selection,
    setPrompt,
    showTier,
    source,
    status,
    step,
    tier,
  };
}

export function EditScreen(props: EditScreenProps) {
  const {
    chooseTier,
    handlePromptSubmit,
    mode,
    planned,
    proceedFromOperation,
    prompt,
    result,
    scale,
    selection,
    setPrompt,
    showTier,
    source,
    status,
    step,
    tier,
  } = useEdit(props);

  return (
    <Box flexDirection="column">
      <Text bold>Edit</Text>

      {step === "select" && <EditSourcePicker selection={selection} />}

      {/* Operation selection step */}
      {step === "operation" && source && (
        <Box flexDirection="column" marginTop={1}>
          <Text dimColor>Source: {basename(source.output)}</Text>
          <Box flexDirection="column" marginLeft={1} marginTop={1}>
            <Select
              items={OPERATIONS.map((op) => ({
                detail: op.description,
                label: op.label,
              }))}
              labelWidth={18}
              onSelect={(index) => {
                const op = OPERATIONS[index];

                if (op !== undefined) {
                  proceedFromOperation(op.key);
                }
              }}
            />
          </Box>
        </Box>
      )}

      {/* Show source after operation selection */}
      {step !== "select" && step !== "operation" && source && (
        <Box marginBottom={1} marginTop={1}>
          <Text dimColor>Source: {basename(source.output)}</Text>
        </Box>
      )}

      {/* Prompt input for edit mode */}
      {step === "prompt" && (
        <Box flexDirection="column">
          <Text>Describe the change</Text>
          <Box marginTop={1}>
            <Text color="magenta">◆ </Text>
            <TextInput
              onChange={setPrompt}
              onSubmit={handlePromptSubmit}
              placeholder="Change the background to a beach..."
              value={prompt}
            />
          </Box>
        </Box>
      )}

      {/* Scale selection for upscale */}
      {step === "scale" && (
        <Box flexDirection="column">
          <Text>Upscale factor</Text>
          <Box marginTop={1}>
            <Text bold color="magenta">
              ◆ {scale}x
            </Text>
            <Text dimColor> (↑↓ adjust · enter confirm)</Text>
          </Box>
        </Box>
      )}

      {step === "tier" && (
        <Box flexDirection="column">
          <Text>Speed or quality</Text>
          <Box flexDirection="column" marginLeft={1} marginTop={1}>
            <Select
              initialIndex={TIER_OPTIONS.findIndex(
                (option) => option.tier === tier
              )}
              items={TIER_OPTIONS.map((option) => ({
                detail: option.note,
                label: option.tier,
              }))}
              labelWidth={10}
              onSelect={chooseTier}
            />
          </Box>
        </Box>
      )}

      {step === "confirm" && source && mode && (
        <EditReview
          mode={mode}
          planned={planned}
          prompt={prompt}
          scale={scale}
          showTier={showTier}
          source={source}
          tier={tier}
        />
      )}

      {/* Processing */}
      {step === "processing" && (
        <Box>
          <Spinner text={status} />
        </Box>
      )}

      {/* Done */}
      {step === "done" && result && (
        <Box flexDirection="column">
          <ImageSaved result={result} />
          <Box marginTop={1}>
            <Text dimColor>enter home</Text>
          </Box>
        </Box>
      )}
    </Box>
  );
}
