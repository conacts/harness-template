import type { Tool as AiSdkTool, ToolExecutionOptions } from "ai"

import type { ToolApprovalInput } from "@repo/tools"

// @ai-sdk/workflow 1.0.x still reads the deprecated per-tool approval hook and
// does not expose AI SDK v7's generation-level toolApproval configuration.
// Keep that compatibility property isolated here until WorkflowAgent supports
// the replacement API.
export function withWorkflowToolApproval<TInput, TOutput, TContext>(
  tool: AiSdkTool<TInput, TOutput, TContext>,
  approval: (
    input: ToolApprovalInput<TInput>,
    options: ToolExecutionOptions<TContext>
  ) => boolean | PromiseLike<boolean>
): AiSdkTool<TInput, TOutput, TContext> {
  tool.needsApproval = approval

  return tool
}
