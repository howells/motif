# Check how agents choose Motif commands

Each line in [cases.jsonl](cases.jsonl) pairs a request with the expected command, arguments and flags. The evaluation gives a model the CLI guide, linked references and command schema, then grades the proposed command. The grader never submits an image request.

Run these checks from the repository root with the CLI built. Both work offline.

```sh
pnpm --filter @howells/motif-cli exec vitest run tests/routing-grade.test.ts
pnpm eval:routing --dry-run
```

The dry run lists the documents, prompt size and estimated cost. To check a single case, add `--case generate-hero-16x9`.

## Run the evaluation

Removing `--dry-run` spends model tokens. The default is three attempts per case. The runner uses the Anthropic Messages API when `ANTHROPIC_API_KEY` is available, or the signed-in Claude CLI otherwise.

```sh
pnpm eval:routing --case generate-hero-16x9 --runs 1
pnpm eval:routing
```

Inspect the proposed command and any failed checks in `results/`. Compare the full run with [baseline.json](baseline.json). A case counts as a pass only when every attempt succeeds. Use `--write-baseline` only when you intend to replace that comparison.
