import { DEFAULT_TIER } from "@howells/motif-sdk";
import type {
  AspectRatio,
  Resolution,
  TaskInput,
  Tier,
} from "@howells/motif-sdk";
import { useInput } from "ink";
import { useMemo, useState } from "react";

import type { MotifConfig } from "../../utils/config";
import { generateFilename } from "../../utils/image";
import { motifClient } from "../../utils/motif-client";
import {
  acceptsResolution,
  planCost,
  runTask,
  saveRun,
  tierMatters,
} from "../task";
import type { RunResult } from "../task";

type Step =
  | "prompt"
  | "preset"
  | "tier"
  | "aspect"
  | "resolution"
  | "confirm"
  | "generating"
  | "done";

export type ConfirmField = "tier" | "aspect" | "resolution";

export type PostAction = "edit" | "regenerate" | "new" | "home";

interface Review {
  field: ConfirmField | null;
  index: number;
  returnStep: Step;
}

export interface GenerateScreenProps {
  config: MotifConfig;
  onBack: () => void;
  onComplete: (nextScreen?: "home" | "edit" | "generate") => void;
  onError: (err: Error) => void;
}

export function useGeneration({
  config,
  onBack,
  onComplete,
  onError,
}: GenerateScreenProps) {
  const client = useMemo(() => motifClient(config), [config]);
  const [step, setStep] = useState<Step>("prompt");
  const [prompt, setPrompt] = useState("");
  const [tier, setTier] = useState<Tier>(DEFAULT_TIER);
  const [aspect, setAspect] = useState<AspectRatio>(config.defaultAspect);

  const [resolution, setResolution] = useState<Resolution>(
    config.defaultResolution
  );

  const [review, setReview] = useState<Review>({
    field: null,
    index: 0,
    returnStep: "preset",
  });

  const {
    field: confirmField,
    index: confirmIndex,
    returnStep: confirmReturnStep,
  } = review;

  const closeField = () => {
    setReview((current) => ({ ...current, field: null }));
  };

  const [status, setStatus] = useState("");
  const [result, setResult] = useState<RunResult | null>(null);

  const showTier = useMemo(
    () => tierMatters(config, "generate", { aspect }),
    [config, aspect]
  );

  const showResolution = useMemo(
    () =>
      step === "prompt"
        ? true
        : acceptsResolution(client, "generate", {
            aspect,
            prompt: prompt || "preview",
            resolution,
            tier,
          }),
    [client, step, aspect, prompt, resolution, tier]
  );

  const input: TaskInput = useMemo(
    () => ({
      aspect,
      prompt,
      tier,
      ...(showResolution && { resolution }),
    }),
    [aspect, prompt, tier, showResolution, resolution]
  );

  const planned = useMemo(
    () =>
      step === "confirm"
        ? planCost(client, "generate", input)
        : ({ cost: "" } as const),
    [client, step, input]
  );

  const goToConfirm = (from: Step = step) => {
    setReview({ field: null, index: 0, returnStep: from });
    setStep("confirm");
  };

  const manualSteps = (): Step[] => [
    "prompt",
    "preset",
    ...(showTier ? (["tier"] as const) : []),
    "aspect",
    ...(showResolution ? (["resolution"] as const) : []),
    "confirm",
  ];

  const handleEscapeKey = () => {
    if (step === "generating") {
      return;
    }

    if (step === "confirm" && confirmField) {
      closeField();

      return;
    }

    if (step === "prompt") {
      onBack();
    } else if (step === "done") {
      onComplete();
    } else if (step === "confirm") {
      setStep(confirmReturnStep);
    } else {
      const steps = manualSteps();
      const currentIdx = steps.indexOf(step);
      const previous = steps[currentIdx - 1];

      if (previous !== undefined) {
        setStep(previous);
      }
    }
  };

  const handlePresetInput = (key: { tab?: boolean }) => {
    if (key.tab === true) {
      setStep(showTier ? "tier" : "aspect");
    }
  };

  const chooseAspect = (chosen: AspectRatio) => {
    setAspect(chosen);

    if (
      acceptsResolution(client, "generate", {
        aspect: chosen,
        prompt,
        resolution,
        tier,
      })
    ) {
      setStep("resolution");
    } else {
      goToConfirm("aspect");
    }
  };

  const confirmFields: ConfirmField[] = [
    ...(showTier ? (["tier"] as const) : []),
    "aspect",
    ...(showResolution ? (["resolution"] as const) : []),
  ];

  const runGeneration = async () => {
    setStep("generating");
    setStatus("Generating...");

    try {
      const output = await runTask(client, "generate", input);

      setStatus("Saving...");
      setResult(
        await saveRun(output, generateFilename(), {
          aspect,
          prompt,
          resolution,
        })
      );

      setStep("done");
    } catch (error) {
      onError(error instanceof Error ? error : new Error(String(error)));
      setStep("confirm");
    }
  };

  const handleConfirmInput = (
    input: string,
    key: { upArrow?: boolean; downArrow?: boolean; return?: boolean }
  ) => {
    if (confirmField) {
      return; // the field's own list is handling the keys
    }

    if (key.upArrow === true) {
      setReview((current) => ({
        ...current,
        index: current.index > 0 ? current.index - 1 : confirmFields.length - 1,
      }));
    } else if (key.downArrow === true) {
      setReview((current) => ({
        ...current,
        index: current.index < confirmFields.length - 1 ? current.index + 1 : 0,
      }));
    } else if (key.return === true) {
      const field = confirmFields[confirmIndex];

      if (field !== undefined) {
        setReview((current) => ({ ...current, field }));
      }
    } else if (input === "y" && "cost" in planned) {
      // Fire-and-forget: ink input handlers are synchronous, and
      // runGeneration reports failures through its own try/catch + onError.
      void runGeneration();
    } else if (input === "n") {
      onBack();
    }
  };

  const handleDoneAction = (action: PostAction | undefined) => {
    switch (action) {
      case "edit": {
        onComplete("edit");
        break;
      }

      case "regenerate": {
        setStep("preset");
        break;
      }

      case "new": {
        setPrompt("");
        setResult(null);
        setStep("prompt");
        break;
      }

      case "home": {
        onComplete("home");
        break;
      }

      case undefined: {
        break;
      }
    }
  };

  useInput((input, key) => {
    if (key.escape) {
      handleEscapeKey();

      return;
    }

    if (step === "preset") {
      handlePresetInput(key);
    } else if (step === "confirm") {
      handleConfirmInput(input, key);
    }
  });

  const handlePromptSubmit = (value: string) => {
    if (value.trim()) {
      setPrompt(value.trim());
      setStep("preset");
    }
  };

  const chooseTier = (value: Tier) => {
    setTier(value);
    setStep("aspect");
  };

  return {
    aspect,
    chooseAspect,
    chooseTier,
    closeField,
    confirmField,
    confirmFields,
    confirmIndex,
    goToConfirm,
    handleDoneAction,
    handlePromptSubmit,
    planned,
    prompt,
    resolution,
    result,
    setAspect,
    setPrompt,
    setResolution,
    setTier,
    status,
    step,
    tier,
  };
}
