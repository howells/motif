import { existsSync } from "node:fs";
import { basename } from "node:path";

import type { AspectRatio, Resolution } from "@howells/motif-sdk";
import { useCallback, useEffect, useState } from "react";

import { loadHistory } from "../../utils/config";
import type { Generation, MotifConfig } from "../../utils/config";
import { imageSource } from "../../utils/motif-client";
import { hasText } from "../../utils/text";

export function useEditSource(
  config: MotifConfig,
  onError: (err: Error) => void,
  skipToOperation: boolean,
  setStep: (step: "operation") => void
) {
  const [generations, setGenerations] = useState<Generation[]>([]);
  const [selectedGen, setSelectedGen] = useState<Generation | null>(null);
  const [customPath, setCustomPath] = useState("");
  const [useCustomPath, setUseCustomPath] = useState(false);
  const [image, setImage] = useState<string | null>(null);

  // For custom path mode, create a pseudo-generation object
  const getSourceImage = useCallback((): {
    output: string;
    prompt: string;
    fromHistory: boolean;
    aspect: AspectRatio;
    resolution: Resolution;
  } | null => {
    if (useCustomPath && hasText(customPath)) {
      return {
        aspect: config.defaultAspect,
        fromHistory: false,
        output: customPath.trim(),
        prompt: basename(customPath),
        resolution: config.defaultResolution,
      };
    }

    return selectedGen === null ? null : { ...selectedGen, fromHistory: true };
  }, [
    useCustomPath,
    customPath,
    config.defaultAspect,
    config.defaultResolution,
    selectedGen,
  ]);

  /**
   * Read the source image, then go to the operations. The cost can only be
   * worked out from the image, so nothing past this step runs until it has
   * loaded; a file that cannot be read goes through onError and the screen
   * stays where it is.
   */
  const loadSource = useCallback(
    async (path: string) => {
      try {
        setImage(await imageSource(path));
        setStep("operation");
      } catch (error) {
        onError(error instanceof Error ? error : new Error(String(error)));
      }
    },
    [onError, setStep]
  );

  useEffect(() => {
    let cancelled = false;

    const loadGenerations = async () => {
      try {
        const history = await loadHistory();

        if (cancelled) {
          return;
        }

        if (history.generations.length === 0) {
          setUseCustomPath(true);

          return;
        }

        const latest = history.generations.at(-1) ?? null;
        setGenerations([...history.generations].reverse());
        setSelectedGen(latest);

        if (skipToOperation && latest !== null) {
          await loadSource(latest.output);
        }
      } catch (error) {
        if (!cancelled) {
          onError(error instanceof Error ? error : new Error(String(error)));
        }
      }
    };

    // Fire-and-forget: useEffect callbacks cannot be async, so a failed load
    // reaches the error banner through onError instead of an unhandled rejection.
    void loadGenerations();

    return () => {
      cancelled = true;
    };
  }, [skipToOperation, loadSource, onError]);

  const proceedFromCustomPath = () => {
    const path = customPath.trim();

    if (!path) {
      return;
    }

    if (!existsSync(path)) {
      onError(new Error(`File not found: ${path}`));

      return;
    }

    void loadSource(path);
  };

  const handleSelectInput = (
    input: string,
    key: {
      tab?: boolean;
      ctrl?: boolean;
      meta?: boolean;
      return?: boolean;
      upArrow?: boolean;
      downArrow?: boolean;
    }
  ) => {
    if (useCustomPath) {
      if (key.tab === true && generations.length > 0) {
        setUseCustomPath(false);
      }
    } else if (key.tab === true) {
      setUseCustomPath(true);
    } else if (
      hasText(input) &&
      key.return !== true &&
      key.upArrow !== true &&
      key.downArrow !== true &&
      key.ctrl !== true &&
      key.meta !== true
    ) {
      setCustomPath(input);
      setUseCustomPath(true);
    }
  };

  return {
    customPath,
    generations,
    getSourceImage,
    handleSelectInput,
    image,
    loadSource,
    proceedFromCustomPath,
    setCustomPath,
    setSelectedGen,
    useCustomPath,
  };
}
