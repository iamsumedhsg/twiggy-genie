import { setTimeout as delay } from "node:timers/promises";

// Only classification, restriction extraction and action planning opt in.
// Keep decoding outside this boundary so malformed proposals fail closed.
export async function fetchInterpretation(
  request: () => Promise<Response>,
  signal: AbortSignal,
  reserveRetry?: () => Promise<void>,
) {
  signal.throwIfAborted();
  const response = await request().catch(error => {
    signal.throwIfAborted();
    if (error instanceof TypeError && error.message === "fetch failed") return undefined;
    throw error;
  });
  let wait = 150;
  if (response) {
    if (![408, 429, 500, 502, 503, 504].includes(response.status)) return response;
    const hint = response.headers.get("retry-after")?.trim();
    if (!hint && response.status === 429) return response;
    if (hint) {
      if (/^\d+$/.test(hint)) wait = Number(hint) * 1000;
      else if (hint.endsWith("GMT")) wait = Math.max(0, Date.parse(hint) - Date.now());
      else return response;
      if (!Number.isFinite(wait) || wait > 2500) return response;
    }
    await response.body?.cancel();
  }
  await delay(wait + 100, undefined, { signal }).catch(error => {
    signal.throwIfAborted();
    throw error;
  });
  await reserveRetry?.();
  signal.throwIfAborted();
  return request();
}

export function checkProvider(response: Response) {
  if (response.status === 429) throw new Error("rate_limit");
  if ([408, 504].includes(response.status)) throw new DOMException("Provider timeout", "TimeoutError");
}

export function interruption(error: unknown, language = "English") {
  const limited = error instanceof Error && error.message === "rate_limit";
  if (!limited && !(error instanceof Error && error.name === "TimeoutError")) return;
  if (language === "Hindi") return limited ? "अभी अनुरोध की सीमा पूरी हो गई है। थोड़ी देर बाद कोशिश करें।" : "जवाब आने में देर हो गई। फिर कोशिश करें।";
  if (language === "Hinglish") return limited ? "Rate limit aa gayi. Thodi der baad try karo." : "Request time out ho gayi. Phir try karo.";
  return limited ? "Rate limit reached. Please try again shortly." : "The request timed out. Please try again.";
}
