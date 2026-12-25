// Preloaded only in the disposable Next child. Forward SSE bytes unchanged and
// retain only token counts. The DB ledger remains authoritative for charges.
import { appendFileSync } from "node:fs";

const upstream = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const result = await upstream(input, init);
  if (result.url !== "https://api.aicredits.in/v1/chat/completions" || !result.ok || !result.body)
    return result;
  const decoder = new TextDecoder();
  let pending = "";
  const tap = new TransformStream({
    transform(chunk, controller) {
      pending += decoder.decode(chunk, { stream: true });
      const lines = pending.split("\n");
      pending = lines.pop();
      for (const line of lines) {
        if (!line.startsWith("data:") || !line.includes('"usage"')) continue;
        let data;
        try {
          data = JSON.parse(line.slice(5));
        } catch {
          continue;
        }
        const u = data.usage;
        if (u?.prompt_tokens > 0 && u.completion_tokens > 0)
          appendFileSync(
            process.env.TWIGGY_USAGE_FILE,
            JSON.stringify({
              model: data.model,
              input: u.prompt_tokens,
              output: u.completion_tokens,
            }) + "\n",
          );
      }
      controller.enqueue(chunk);
    },
  });
  return new Response(result.body.pipeThrough(tap), result);
};
