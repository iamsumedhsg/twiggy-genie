"use client";
import { useState, useEffect, useRef, useCallback } from "react";
import { ArrowUpRight, ShoppingBag, Send, Soup } from "lucide-react";
import type { View } from "../../lib/commerce";
import type { Price } from "../../lib/agents/reconcile";

type Turn = {
  id: string;
  request: string;
  text: string;
  steps: string[];
  price?: Price;
  until?: string;
  shown?: string;
};

export default function Chat({ initial }: { initial: View }) {
  const [cart, setCart] = useState(initial);
  const [offline, setOffline] = useState(false);
  const sequence = useRef(0);
  const refresh = useCallback(async () => {
    const n = ++sequence.current;
    try {
      const response = await fetch("/api/account/commerce", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "view" }), signal: AbortSignal.timeout(8000),
      });
      if (!response.ok) throw Error();
      const next: View = await response.json();
      if (n === sequence.current) {
        setCart(old => old.cart.version > next.cart.version ? old : next);
        setOffline(false);
      }
    } catch {
      if (n === sequence.current) setOffline(true);
    }
  }, []);
  useEffect(() => {
    const poll = () => { if (!document.hidden) void refresh(); };
    const timer = setInterval(poll, 5000);
    window.addEventListener("focus", poll);
    window.addEventListener("online", poll);
    document.addEventListener("visibilitychange", poll);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", poll);
      window.removeEventListener("online", poll);
      document.removeEventListener("visibilitychange", poll);
    };
  }, [refresh]);
  const [rows, setRows] = useState<Turn[]>([]);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const log = useRef<HTMLDivElement>(null);
  const sending = useRef(false);
  const last = rows.at(-1);
  const disabled = busy || last?.text === "Working…";
  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [rows]);
  async function history() {
    const r = await fetch("/api/genie");
    if (!r.ok) throw Error();
    const turns: Turn[] = await r.json();
    setRows(turns);
  }
  useEffect(() => {
    if (busy || !last?.until) return;
    const timer = setTimeout(
      () => {
        if (sending.current) return;
        setRows([]);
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
          if (event.discard) turn.text = "";
          if (event.step) turn.steps.push(event.step);
          if (event.part) turn.text += event.part;
          if (event.done) {
            turn.shown = event.shown;
            reset = event.reset;
            turn.price = event.price;
            turn.until = event.until;
            finished = true;
          }
          show();
        }
      }
      if (!finished) throw Error();
    } catch {
      setError("Check your latest messages and orders before trying again.");
      await history().catch(() => {});
    } finally {
      await refresh();
      sending.current = false;
      setBusy(false);
    }
  }
  const { spend, minutes } = cart.cart.rules;
  const strict = last?.price?.comparison === "lt" && last.price.value - 1 === spend;
  const shown = last?.shown === (cart.pending?.challenge ?? cart.pending?.id) ? last?.shown : undefined;
  return <div className="conversation">
    <section className="composer" aria-labelledby="welcome">
      <h1 id="welcome"><Soup aria-hidden size={32}/>{rows.length ? "Genie" : "Start a chat with Genie"}</h1>
      <div className="thread" ref={log} role="log" aria-label="Chat history">
        {!rows.length && <p>Tell me what you’re craving, your budget and how soon you need it. English or Hinglish works.</p>}
        {rows.map(turn => <article key={turn.id}>
          <p className="question">{turn.request}</p>
          {!!turn.steps.length && <details open={!turn.text}>
            <summary>Tool activity</summary>
            {turn.steps.map((s,i) => <small key={i}>{s}</small>)}
          </details>}
          <div className="reply">{turn.text || "Thinking…"}</div>
        </article>)}
      </div>
      {error && <p role="alert">{error}</p>}
      <form onSubmit={e => {
        e.preventDefault();
        const form = e.currentTarget;
        const request = String(new FormData(form).get("message")).trim();
        if (!request || disabled) return;
        void submit(request, shown);
        form.reset();
      }}>
        <fieldset disabled={disabled}>
          <textarea name="message" aria-label="Message" required rows={2} maxLength={800}
            placeholder="What are you craving today?"
            onKeyDown={e => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                e.currentTarget.form?.requestSubmit();
              }
            }}/>
          <div className="actions">
            <small>{shown ? "Reply yes or no" : "English or Hinglish"}</small>
            <button><Send size={16} aria-hidden/>Send message</button>
          </div>
        </fieldset>
      </form>
      <a href="/discover">Browse restaurants <ArrowUpRight size={16} aria-hidden/></a>
    </section>
    <aside className="cart panel" aria-label="Your cart">
      <h2><ShoppingBag size={22} aria-hidden/> Your cart</h2>
      {offline && <p role="alert">Cart refresh failed. Check your connection.</p>}
      {!cart.items.length && <p>Your cart is empty.</p>}
      {cart.items.map(item => <div className="cost" key={item.id}>
        <span>{item.quantity} × {item.name}</span><b>₹{item.quantity * item.price}</b>
      </div>)}
      <div className="total">Total <strong>₹{cart.total}</strong></div>
      {!!cart.items.length && <p>About {Math.ceil(cart.eta)} min</p>}
      {spend != null && <p>Order limit {strict ? "under ₹" + last.price?.value : "up to ₹" + spend}</p>}
      {minutes != null && <p>Within {minutes} minutes</p>}
      <a href="/discover#cart">Edit cart</a>
      {(!!cart.cart.rules.allergens.length || !!cart.cart.rules.diets.length) &&
        <p><a href="/profile?review=limits">Save dietary preferences</a></p>}
      {cart.orders.slice(0,1).map(o => <p key={o.id}><b>{o.status}</b><br/>Order ID {o.id}</p>)}
    </aside>
  </div>;
}
