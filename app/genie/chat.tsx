"use client";
import type { Price } from "../../lib/agents/reconcile";
import type { Draft } from "../../lib/agents/state";
import { useState, useEffect, useRef } from "react";
import { useVoice } from "./voice";

type Turn = {
  price?: Price;
  draft?: Draft;
  until?: string;
  id: string;
  request: string;
  steps: string[];
  text: string;
  shown?: string;
};
export default function Chat({
  refresh,
  onPrice,
  onDraft,
  pending,
}: {
  onPrice: (p?: Price) => void;
  onDraft: (draft?: Draft) => void;
  refresh: () => Promise<void>;
  pending?: string;
}) {
  const [rows, setRows] = useState<Turn[]>([]);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const log = useRef<HTMLDivElement>(null);
  const sending = useRef(false);
  const last = rows.at(-1);
  const disabled = busy || last?.text === "Working…";
  const voice = useVoice(disabled, last?.shown === pending ? pending : undefined, last?.text ?? "", submit);
  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [rows]);
  async function history() {
    const r = await fetch("/api/genie");
    if (!r.ok) throw Error();
    const turns: Turn[] = await r.json();
    setRows(turns);
    onPrice(turns.at(-1)?.price);
    onDraft(turns.at(-1)?.draft);
  }
  useEffect(() => {
    if (busy || !last?.until) return;
    const timer = setTimeout(
      () => {
        if (sending.current) return;
        setRows([]);
        onDraft(undefined);
        onPrice(undefined);
        void history().catch(() => setError("Reload to recover the latest session."));
      },
      Math.max(0, Date.parse(last.until) - Date.now() + 250),
    );
    return () => clearTimeout(timer);
  }, [busy, last?.until]);
  useEffect(() => {
    history()
      .catch(() => setError("Could not load history. Reload to retry."))
      .finally(() => setBusy(false));
  }, []);
  useEffect(() => {
    if (busy || rows.at(-1)?.text !== "Working…") return;
    const timer = setTimeout(
      () => history().catch(() => setError("Reload to recover your last turn.")),
      2500,
    );
    return () => clearTimeout(timer);
  }, [rows, busy]);
  async function submit(request: string, shown: string | undefined) {
    if (!request || disabled || sending.current) return;
    sending.current = true;
    voice.stop();
    setBusy(true);
    setError("");
    const id = crypto.randomUUID();
    const turn: Turn = { id, request, steps: [], text: "" };
    let reset = false;
    const show = () => setRows([...(reset ? [] : rows), { ...turn }]);
    show();
    try {
      const r = await fetch("/api/genie", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, message: request, shown }),
      });
      if (!r.ok || !r.body) throw Error();
      const reader = r.body.pipeThrough(new TextDecoderStream()).getReader();
      let pending = "",
        finished = false;
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        const events = (pending + value).split("\n");
        pending = events.pop()!;
        for (const line of events) {
          const event = JSON.parse(line);
          if (event.step) turn.steps.push(event.step);
          if (event.part) turn.text += event.part;
          if (event.done) {
            turn.shown = event.shown;
            reset = event.reset;
            turn.draft = event.draft;
            turn.until = event.until;
            onDraft(turn.draft);
            onPrice(event.price);
            finished = true;
          }
          show();
        }
      }
      if (!finished) throw Error();
      voice.read(turn.text);
    } catch {
      setError("Check your latest messages and orders before trying again.");
      await history().catch(() => {});
    } finally {
      await refresh();
      sending.current = false;
      setBusy(false);
    }
  }
  return (
    <section className="panel dialogue" aria-labelledby="chat">
      <h2 id="chat">Chat with Genie</h2>
      <div ref={log} className="thread" role="log" aria-label="Chat history">
        {!rows.length && (
          <p>Tell me what you’re craving, your budget and how soon you need it. English or Hinglish works.</p>
        )}
        {rows.map((row) => (
          <article key={row.id}>
            <p className="question">{row.request}</p>
            <details open={!row.text}>
              <summary>Tool activity</summary>
              {row.steps.map((s, i) => (
                <small key={i}>{s}</small>
              ))}
            </details>
            <div className="reply">{row.text}</div>
          </article>
        ))}
      </div>
      {error && <p role="alert">{error}</p>}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const form = e.currentTarget;
          void submit(String(new FormData(form).get("message")).trim(), last?.shown);
          form.reset();
        }}
      >
        <label>
          Message
          <textarea
            name="message"
            required
            maxLength={800}
            rows={2}
            placeholder="What sounds good today?"
            onInput={voice.stop}
          />
        </label>
        <div className="actions">
          <button disabled={disabled}>Send message</button>
          <a href="/profile?review=limits">Save dietary preferences</a>
        </div>
        {voice.controls}
      </form>
    </section>
  );
}
