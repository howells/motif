/**
 * Non-blocking `--async` submission shared by `generate`, `vary`, and every
 * Task verb: submits to the queue, writes the pending record `motif resume`
 * reads, and reports the request id without waiting for completion.
 */

import type {
  MotifClient,
  TaskId,
  TaskInput,
  TaskPlan,
} from "@howells/motif-sdk";
import chalk from "chalk";

import { costFields, formatRunCost } from "./cost";
import { exitForErrorCode } from "./errors";
import { emit, emitError, isStructured } from "./output";
import type { EmitOptions } from "./output";
import { pendingRun, writePendingRun } from "./pending-runs";
import type { PendingRun } from "./pending-runs";
import { exitTaskError, taskFields } from "./task-model";

export interface AsyncSubmitRequest {
  command: string;
  input: TaskInput;
  output: string | null;
  pipeline: PendingRun["pipeline"];
  plan: TaskPlan;
  storedRun: object;
  task: TaskId;
}

export async function submitAsyncRun(
  client: MotifClient,
  request: AsyncSubmitRequest,
  emitOpts: EmitOptions
): Promise<void> {
  const submitted = await client.submit(request.task, request.input);

  if (submitted.isErr()) {
    exitTaskError(submitted.error, emitOpts.format, {
      model: request.plan.model,
      task: request.task,
    });
  }

  const { plan, requestId } = submitted.value;
  let pendingFailure: string | undefined;

  try {
    await writePendingRun(
      pendingRun(
        requestId,
        request.command,
        plan,
        request.pipeline,
        request.storedRun
      )
    );
  } catch (error) {
    pendingFailure = error instanceof Error ? error.message : String(error);
  }

  const resumeCommand = `motif resume ${requestId}`;

  if (isStructured(emitOpts.format)) {
    emit(
      {
        async: true,
        command: request.command,
        ...taskFields(plan),
        output: request.output,
        requestId,
        ...(pendingFailure === undefined
          ? { resume: resumeCommand }
          : { pendingRecord: `not written: ${pendingFailure}` }),
        status: "queued",
      },
      emitOpts
    );
  } else {
    console.log(chalk.green(`✓ Submitted (${requestId})`));
    console.log(
      `  Cost:         ${chalk.yellow(formatRunCost(costFields(plan.cost)))}`
    );
    console.log(
      `  Output:       ${chalk.dim(request.output ?? "none, data only")}`
    );

    if (pendingFailure === undefined) {
      console.log(`  Collect with: ${chalk.cyan(resumeCommand)}`);
    }
  }

  if (pendingFailure !== undefined) {
    emitError(
      {
        code: "FILE_ACCESS_FAILED",
        details: { requestId, task: request.task },
        instance: `urn:fal:request:${requestId}`,
        message: `Run ${requestId} was accepted by fal, but Motif could not save its pending record: ${pendingFailure}`,
      },
      emitOpts.format
    );
    exitForErrorCode("FILE_ACCESS_FAILED");
  }
}
