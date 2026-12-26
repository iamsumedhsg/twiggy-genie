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
