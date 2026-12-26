import "server-only";
import { reservePair } from "./agents/budget";
import { database } from "./db";
import { Refusal } from "./commerce";
import { payload, decode, quote } from "./agents/protocol";
import { operations, type Role } from "./agents/contracts";
import type { z } from "zod";

function provider(message: string, context: object, signal: AbortSignal) {
  const env = process.env;
  // The disposable eval/benchmark harness supplies rates and an explicit budget.
  // Hosted conversations never compete for the old singleton ledger.
  const metered = env.VERCEL_ENV !== "production" && !!env.AICREDITS_CAP_INR;
  const cap = Math.floor(Number(env.AICREDITS_CAP_INR) * 1e6);
  const key = env.AICREDITS_API_KEY;
  const prepare = <R extends Role>(role: R, prefix: string) => {
    const model = env[prefix + "MODEL"];
    const input = Number(env[prefix + "INPUT_INR"]),
      output = Number(env[prefix + "OUTPUT_INR"]);
    if (!model || !key || (metered && (!Number.isSafeInteger(cap) || cap <= 0 || !(input > 0 && output > 0))))
      throw new Refusal("configuration", "Chat is awaiting model setup. You can still use manual checkout.");
    const body = payload(role, model, message, context);
    const price = metered ? quote(body, input, output) : null;
    return {
      reserve: price?.reserve ?? 0,
      async run() {
        const response = await fetch(
          (env.AICREDITS_BASE_URL || "https://api.aicredits.in/v1").replace(/\/+$/, "") + "/chat/completions",
          {
            method: "POST",
            signal: AbortSignal.any([signal, AbortSignal.timeout(28000)]),
            redirect: "error",
            headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
            body,
          },
        );
        const { data, usage } = await decode(role, response);
        const delta = price ? price.charge(usage) - price.reserve : 0;
        if (delta) await database()`UPDATE genie_spend SET micros=micros+${delta}`;
        return data as z.infer<(typeof operations)[R]>;
      },
    };
  };
  return { prepare, metered, cap };
}

export async function recommend(message: string, context: object, signal: AbortSignal) {
  const { prepare, metered, cap } = provider(message, context,
    AbortSignal.any([signal, AbortSignal.timeout(8000)]));
  const rank = prepare("recommend_v1", "AICREDITS_");
  if (metered && !(await reservePair(database(), cap, rank.reserve, 0))) return;
  return rank.run();
}

export async function interpret(message: string, context: object, signal: AbortSignal) {
  const { prepare, metered, cap } = provider(message, context, signal);
  const extract = prepare("extract_restrictions_v1", "AICREDITS_EXTRACT_");
  const plan = prepare("plan_action_v1", "AICREDITS_");
  if (metered && !(await reservePair(database(), cap, extract.reserve, plan.reserve)))
    throw new Refusal("allowance", "Chat allowance reached. Manual checkout is still available.");
  const [r, a] = await Promise.allSettled([extract.run(), plan.run()]);
  return {
    extraction: r.status === "fulfilled" ? r.value : undefined,
    action: a.status === "fulfilled" ? a.value : undefined,
  };
}
