import { basename } from "node:path";

import { Box, Text } from "ink";
import TextInput from "ink-text-input";

import { Select } from "../components/select";
import type { useEditSource } from "./use-edit-source";

export function EditSourcePicker({
  selection,
}: {
  selection: ReturnType<typeof useEditSource>;
}) {
  const {
    customPath,
    generations,
    loadSource,
    proceedFromCustomPath,
    setCustomPath,
    setSelectedGen,
    useCustomPath,
  } = selection;

  return (
    <Box flexDirection="column" marginTop={1}>
      {useCustomPath ? (
        <>
          <Text dimColor>
            Image path or drop a file
            {generations.length > 0 ? " (tab for history)" : ""}
          </Text>
          <Box marginTop={1}>
            <Text color="magenta">◆ </Text>
            <TextInput
              onChange={setCustomPath}
              onSubmit={proceedFromCustomPath}
              placeholder="/path/to/image.png"
              value={customPath}
            />
          </Box>
        </>
      ) : (
        <>
          <Text dimColor>
            Choose an image (↑↓ navigate · tab to enter a path)
          </Text>
          <Box flexDirection="column" marginLeft={1} marginTop={1}>
            <Select
              items={generations.slice(0, 8).map((gen) => ({
                id: gen.id,
                detail: basename(gen.output).slice(0, 20),
                label: `${gen.prompt.slice(0, 32)}${gen.prompt.length > 32 ? "..." : ""}`,
              }))}
              labelWidth={36}
              onSelect={(index) => {
                const gen = generations[index];

                if (gen !== undefined) {
                  setSelectedGen(gen);
                  void loadSource(gen.output);
                }
              }}
            />
          </Box>
          {generations.length > 8 && (
            <Box marginLeft={1} marginTop={1}>
              <Text dimColor>+{generations.length - 8} more in gallery</Text>
            </Box>
          )}
        </>
      )}
    </Box>
  );
}
