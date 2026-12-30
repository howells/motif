import { Box, Text } from "ink";

import type { RunResult } from "../task";

export function ImageSaved({ result }: { result: RunResult }) {
  return (
    <>
      <Text bold color="green">
        ◆ Image saved
      </Text>
      <Box flexDirection="column" marginLeft={2} marginTop={1}>
        <Text>
          Saved: <Text color="cyan">{result.path}</Text>
        </Text>
        <Text dimColor>
          {result.dims} · {result.size} · {result.cost}
        </Text>
        {result.historyFailure !== undefined && (
          <Text color="yellow">
            Not recorded in history: {result.historyFailure.message}
          </Text>
        )}
      </Box>
    </>
  );
}
