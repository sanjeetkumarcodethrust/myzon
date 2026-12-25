import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { runMyzonAgent } from "../../ai/agents/myzon.agent.js";
import { isLlmConfigured } from "../../ai/providers/llm.provider.js";

const shouldRun = process.env.RUN_LIVE_AI_TEST === "1" && isLlmConfigured();

describe("MyZon AI Live Provider Smoke Test", { skip: !shouldRun }, () => {
  it("completes a live LLM tool-calling query against MyZon catalog", async () => {
    const res = await runMyzonAgent({
      message: "Find smartphones under 50000 and mention one option",
      guestSessionId: `smoke_${Date.now()}`,
    });

    assert.ok(res.reply.length > 0);
    assert.ok(res.toolExecutions.length >= 1);
  });
});
