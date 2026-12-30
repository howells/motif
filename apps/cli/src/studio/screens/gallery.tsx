import { Box, Text, useInput } from "ink";
import { useState } from "react";

import type { History } from "../../utils/config";
import { formatRunCost } from "../../utils/cost";
import { openImage } from "../../utils/image";
import { historyDate } from "../history-date";

interface GalleryScreenProps {
  history: History;
  onBack: () => void;
}

export function GalleryScreen({ history, onBack }: GalleryScreenProps) {
  const [cursor, setCursor] = useState(0);
  const pageSize = 8;
  const generations = history.generations.toReversed();
  const page = Math.floor(cursor / pageSize);
  const selectedIndex = cursor % pageSize;
  const totalPages = Math.ceil(generations.length / pageSize);
  const pageItems = generations.slice(page * pageSize, (page + 1) * pageSize);

  useInput((_input, key) => {
    if (key.escape) {
      onBack();

      return;
    }

    if (key.upArrow) {
      setCursor((current) => Math.max(0, current - 1));
    }

    if (key.downArrow) {
      setCursor((current) =>
        Math.min(Math.max(0, generations.length - 1), current + 1)
      );
    }

    if (key.leftArrow) {
      setCursor((current) =>
        current < pageSize
          ? current
          : (Math.floor(current / pageSize) - 1) * pageSize
      );
    }

    if (key.rightArrow) {
      setCursor((current) => {
        const nextPage = (Math.floor(current / pageSize) + 1) * pageSize;

        return nextPage < generations.length ? nextPage : current;
      });
    }

    const selected = pageItems[selectedIndex];

    if (key.return && selected) {
      // Best-effort and never throws; a deleted image just does not open.
      openImage(selected.output);
    }
  });

  if (generations.length === 0) {
    return (
      <Box flexDirection="column">
        <Text bold>Gallery</Text>
        <Box marginTop={1}>
          <Text dimColor>No images yet. Make one from Generate.</Text>
        </Box>
      </Box>
    );
  }

  return (
    <Box flexDirection="column">
      <Box marginBottom={1}>
        <Text bold>Gallery</Text>
        <Text dimColor>
          {" "}
          ({generations.length} {generations.length === 1 ? "image" : "images"})
        </Text>
      </Box>

      {pageItems.map((gen, index) => {
        const isSelected = index === selectedIndex;
        const timeStr = historyDate(gen.timestamp, true);

        return (
          <Box key={gen.id} marginLeft={1}>
            <Text bold={isSelected} color={isSelected ? "magenta" : undefined}>
              {isSelected ? "◆ " : "  "}
            </Text>
            <Box width={45}>
              <Text color={isSelected ? "cyan" : undefined}>
                {gen.prompt.slice(0, 35)}
                {gen.prompt.length > 35 ? "..." : ""}
              </Text>
            </Box>
            <Box width={18}>
              <Text dimColor>{formatRunCost(gen)}</Text>
            </Box>
            <Text dimColor>{timeStr}</Text>
          </Box>
        );
      })}

      {totalPages > 1 && (
        <Box marginTop={1}>
          <Text dimColor>
            Page {page + 1}/{totalPages} (←→ page)
          </Text>
        </Box>
      )}

      <Box marginTop={1}>
        <Text dimColor>enter open esc back</Text>
      </Box>
    </Box>
  );
}
