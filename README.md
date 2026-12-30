# Motif

[Motif](https://motif-sdk.dev) is a Node.js SDK and CLI for generating and editing images. Use the same API across image models, with sensible defaults for model, size and format.

Both examples work offline with Node.js 22.12 or later. A dry run shows the model Motif would use and the estimated cost, when known. No fal key or credits required.

## Node.js

```sh
npm install @howells/motif-sdk
```

Save this example as `preview.mjs` and run `node preview.mjs`.

```ts
import { createMotif } from "@howells/motif-sdk";

const motif = createMotif();
const plan = motif.plan(
  "generate",
  { prompt: "A stoneware lamp on an oak desk", aspect: "4:3" },
  { dryRun: true }
);

if (plan.isErr()) throw plan.error;
console.log(plan.value.model, plan.value.size, plan.value.cost);
```

The [SDK guide](https://motif-sdk.dev/docs/sdk) covers [editing a local photo](https://motif-sdk.dev/docs/sdk#generate-and-edit), [task inputs](https://motif-sdk.dev/docs/sdk#task-inputs) and [queuing a request](https://motif-sdk.dev/docs/sdk#queue-a-request).

## Command line

```sh
npm install -g @howells/motif-cli
motif "A stoneware lamp on an oak desk" -a 4:3 -o lamp.png --dry-run
```

[Set your fal key](https://motif-sdk.dev/docs/setup) and remove `--dry-run` to generate and save the image. This uses fal credits. An unknown cost (`null`) means the price depends on usage.

[CLI quickstart](https://motif-sdk.dev/docs/quickstart) · [All commands](https://motif-sdk.dev/docs/commands) · [Claude Code and agents](https://motif-sdk.dev/docs/agents) · [Seamless texture checker](https://motif-sdk.dev/seamless-texture-checker)

## Development

Use Node.js 24.15 or later and the pnpm version in `package.json`.

```sh
pnpm install --frozen-lockfile
pnpm build
pnpm typecheck
pnpm lint
pnpm test
```

Edit the [SDK](packages/motif-sdk), [CLI](apps/cli), [guides](apps/docs/docs) or [homepage](apps/bench). The [command reference](apps/docs/scripts/generate-commands.ts) builds from the CLI schema, SDK model list and [examples](apps/docs/scripts/commands.ts). Run `pnpm --filter @motif/docs generate` after building the CLI to check the examples offline.
