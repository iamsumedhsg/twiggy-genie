"use client";

import { useCallback, useEffect, useRef, useState } from "react";

// lib.dom provides the results but not the recognition controller.
type Recognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult(e: { results: SpeechRecognitionResultList }): void;
  onerror(e: { error: string }): void;
  onend(): void;
  start(): void;
  abort(): void;
};
type Recognizer = new () => Recognition;
function recognizer() {
  const browser = window as Window & { SpeechRecognition?: Recognizer; webkitSpeechRecognition?: Recognizer };
  return browser.SpeechRecognition ?? browser.webkitSpeechRecognition;
}

const failures: Record<string, string> = {
  "not-allowed": "Microphone access denied. Allow it in browser settings or type instead.",
  "service-not-allowed": "Speech recognition is blocked. Type your message instead.",
  "audio-capture": "No working microphone found. Check your device or type instead.",
  "no-speech": "No speech detected. Try again or type your message.",
  "language-not-supported": "This speech language is unavailable. Choose another or type instead.",
  network: "Speech recognition lost its connection. Try again or type instead.",
};

export function useVoice(
  disabled: boolean,
  shown: string | undefined,
  reply: string,
  send: (message: string, shown: string | undefined) => Promise<void>,
) {
  const [support, setSupport] = useState<{ input: boolean; output: boolean }>();
  const [language, setLanguage] = useState("en-IN");
  const [listening, setListening] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [speaking, setSpeaking] = useState(false);
  const [auto, setAuto] = useState(false);
  const [error, setError] = useState("");
  const recording = useRef<Recognition | null>(null);
  const playback = useRef<SpeechSynthesisUtterance | null>(null);
  const timeout = useRef<number | undefined>(undefined);
  const active = useRef(false);

  const stop = useCallback(() => {
    // Invalidate callbacks first. Some engines fire end synchronously on abort.
    const mic = recording.current;
    recording.current = null;
    window.clearTimeout(timeout.current);
    setListening(false);
    setTranscript("");
    if (playback.current) {
      playback.current = null;
      window.speechSynthesis.cancel();
      setSpeaking(false);
    }
    try {
      mic?.abort();
    } catch {
      // A failed start can leave the recognizer already stopped.
    }
  }, []);

  useEffect(() => {
    active.current = true;
    setSupport({
      input: !!recognizer(),
      output: !!window.speechSynthesis && !!window.SpeechSynthesisUtterance,
    });
    const hide = () => {
      if (document.hidden) stop();
    };
    const leave = () => {
      active.current = false;
      stop();
    };
    const resume = () => {
      active.current = true;
    };
    window.addEventListener("pagehide", leave);
    window.addEventListener("pageshow", resume);
    window.addEventListener("twiggy:logout", leave);
    document.addEventListener("visibilitychange", hide);
    return () => {
      leave();
      window.removeEventListener("pagehide", leave);
      window.removeEventListener("pageshow", resume);
      window.removeEventListener("twiggy:logout", leave);
      document.removeEventListener("visibilitychange", hide);
    };
  }, [stop]);

  function listen() {
    const BrowserRecognition = recognizer();
    if (!BrowserRecognition || disabled || recording.current || playback.current || !active.current) return;
    setError("");
    // Keep the proof and handler from this click. A later preview or challenge
    // must never be attached to a recording that was already in progress.
    const proof = shown;
    try {
      const mic = new BrowserRecognition();
      recording.current = mic;
      mic.lang = language;
      mic.interimResults = true;
      mic.continuous = false;
      let final = "";
      mic.onerror = ({ error }) => {
        if (recording.current !== mic) return;
        stop();
        setError(failures[error] ?? "Couldn’t recognize speech. Try again or type instead.");
      };
      mic.onresult = ({ results }) => {
        if (recording.current !== mic) return;
        const text = results[0]?.[0]?.transcript.trim() ?? "";
        // A second or conflicting phrase must never turn a partial "yes"
        // into consent. Equal final events belong to the same recording.
        if (results.length !== 1 || (final && (!results[0].isFinal || text !== final))) {
          stop();
          setError("Please say one message at a time. Nothing was sent.");
          return;
        }
        setTranscript(text);
        if (results[0].isFinal) final = text;
      };
      mic.onend = () => {
        if (recording.current !== mic) return;
        recording.current = null;
        window.clearTimeout(timeout.current);
        setListening(false);
        setTranscript("");
        if (!active.current || document.hidden) return;
        if (!final) return setError(failures["no-speech"]);
        if (final.length > 800) return setError("Message too long. Please try a shorter phrase.");
        void send(final, proof);
      };
      setListening(true);
      timeout.current = window.setTimeout(() => {
        if (recording.current === mic) mic.onerror({ error: "no-speech" });
      }, 30000);
      mic.start();
    } catch {
      stop();
      setError("Couldn’t start the microphone. Check permissions or type instead.");
    }
  }

  function play(text: string) {
    if (
      !support?.output ||
      !text ||
      !active.current ||
      document.hidden ||
      recording.current ||
      playback.current
    )
      return;
    setError("");
    try {
      const speech = new SpeechSynthesisUtterance(text);
      // Hinglish replies are written in Latin script.
      speech.lang = /\b(?:hai|kya|liye|nahi|haan|mein|kharch|gaya|chahiye)\b/i.test(text)
        ? "en-IN"
        : language;
      playback.current = speech;
      speech.onend = speech.onerror = (event: SpeechSynthesisEvent) => {
        if (playback.current !== speech) return;
        playback.current = null;
        setSpeaking(false);
        if (event.type === "error") setError("Playback unavailable. Read the reply in chat.");
      };
      setSpeaking(true);
      window.speechSynthesis.speak(speech);
    } catch {
      stop();
      setError("Playback unavailable. Read the reply in chat.");
    }
  }

  const controls = support && (
    <div className="voice" role="group" aria-label="Voice controls">
      <div className="actions">
        {support.input && (
          <>
            <button
              type="button"
              className="mic"
              aria-pressed={listening}
              disabled={!listening && (disabled || speaking)}
              onClick={listening ? stop : listen}
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                aria-hidden="true"
              >
                {listening ? (
                  <rect x="5" y="5" width="14" height="14" rx="2" fill="currentColor" />
                ) : (
                  <>
                    <rect x="9" y="2" width="6" height="12" rx="3" />
                    <path d="M5 10v1a7 7 0 0 0 14 0v-1M12 18v4M9 22h6" />
                  </>
                )}
              </svg>
              {listening ? "Stop listening" : "Speak"}
            </button>
            <select
              aria-label="Speech language"
              value={language}
              disabled={listening || speaking}
              onChange={(e) => setLanguage(e.target.value)}
            >
              <option value="en-IN">English (India)</option>
              <option value="en-US">English (US)</option>
            </select>
          </>
        )}
        {support.output && (
          <>
            <button
              type="button"
              disabled={!speaking && (!reply || listening || disabled)}
              onClick={speaking ? stop : () => play(reply)}
            >
              {speaking ? "Stop playback" : "Play reply"}
            </button>
            <label>
              <input
                type="checkbox"
                checked={auto}
                disabled={disabled}
                onChange={(e) => {
                  setAuto(e.target.checked);
                  if (speaking) stop();
                }}
              />{" "}
              Read replies aloud
            </label>
          </>
        )}
      </div>
      <small role="status">
        {listening
          ? "Listening… " + transcript
          : speaking
            ? "Reading reply…"
            : !support.input
              ? "Voice input unavailable in this browser. You can still type."
              : "Speak sends one message automatically. Your browser may process audio online."}
      </small>
      {error && <small role="alert">{error}</small>}
    </div>
  );
  return {
    controls,
    stop,
    read: (text: string) => {
      if (auto) play(text);
    },
  };
}
