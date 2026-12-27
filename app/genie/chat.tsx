"use client";
import { useCart } from "../cart";
import { deliveryChanged } from "../orders/floating";
import { useState, useEffect, useLayoutEffect, useRef, useCallback } from "react";
import { ArrowUpRight, Send, Soup } from "lucide-react";
import { motion, useReducedMotion } from "framer-motion";
import { Consent, LiveCart, ResultCard } from "./cards";
import type { ChatCard } from "../../lib/agents/cards";
import type { View } from "../../lib/commerce";
import type { Price } from "../../lib/agents/reconcile";

type Turn = {
  id: string;
  request: string;
  text: string;
  steps: string[];
  card?: ChatCard;
  price?: Price;
  until?: string;
  shown?: string;
};

export default function Chat() {
  const {view: cart, setView: setCart} = useCart();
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
  }, [setCart]);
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
  const reduced = useReducedMotion();
  const firstSend = useRef<string | null>(null);
  const follow = useRef(true);
  const last = rows.at(-1);
  const disabled = busy || last?.text === "Working…";
  useLayoutEffect(() => {
    const thread = log.current;
    if (!thread || !follow.current) return;
    thread.scrollTop = thread.scrollHeight;
  }, [rows, busy, cart.cart.version, cart.pending?.id, cart.pending?.challenge, offline]);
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
    follow.current = true;
    if (!rows.length) firstSend.current = id;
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
          if (event.card) turn.card = event.card;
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
      deliveryChanged();
      sending.current = false;
      setBusy(false);
    }
  }
  const spend = cart.cart.rules.spend;
  const strict = last?.price?.comparison === "lt" && last.price.value - 1 === spend;
  const limit = spend == null ? undefined : strict ? "under ₹" + last.price?.value : "up to ₹" + spend;
  const proposal = last?.card?.kind === "cart" ? last.card.proposal : undefined;
  const shown = !offline && (proposal || last?.shown === (cart.pending?.challenge ?? cart.pending?.id)) ? last?.shown : undefined;
  const active = !!rows.length;
  const entering = !reduced && active && firstSend.current === last?.id;
  const browse = <a href="/discover">Browse restaurants <ArrowUpRight size={15} aria-hidden/></a>;
  return <div className={"conversation" + (active ? " active" : "")}>
    <section className="composer" aria-labelledby="welcome">
      {active ? <motion.div className="chat-head" initial={entering ? {opacity: 0} : false}
        animate={{opacity: 1}} transition={{duration: .2, delay: .32}}>
        <h1 id="welcome"><Soup aria-hidden size={24}/>Genie</h1>{browse}
      </motion.div> : <div className="intro">
        <h1 id="welcome"><Soup aria-hidden size={34}/>Start a chat with Genie</h1>
        <p>Tell me what you’re craving, your budget and how soon you need it.</p>
      </div>}
      {active && <motion.div className="thread" ref={log} role="log" aria-label="Chat history"
        onScroll={e => {
          const el = e.currentTarget;
          if (!sending.current) follow.current = el.scrollHeight - el.scrollTop - el.clientHeight < 60;
        }}
        onWheel={e => { if (e.deltaY < 0) follow.current = false; }}
        onTouchMove={() => { follow.current = false; }}
        initial={entering ? { opacity: 0, y: 7 } : false}
        animate={{ opacity: 1, y: 0 }} transition={{ duration: .24, delay: entering ? .42 : 0 }}>
        {rows.map(turn => <motion.article key={turn.id}
          initial={reduced || !sending.current || entering ? false : {opacity: 0, y: 6}}
          animate={{opacity: 1, y: 0}} transition={{duration: .2}}>
          <p className="question">{turn.request}</p>
          <div className="byline"><Soup size={18} aria-hidden/> Genie</div>
          {!!turn.steps.length && <details open={!turn.text}>
            <summary>Tool activity</summary>
            {turn.steps.map((s,i) => <small key={i}>{s}</small>)}
          </details>}
          <div className="reply">{turn.card ? <ResultCard card={turn.card} orders={cart.orders}/> :
            turn.text || <motion.span initial={false} animate={{opacity: reduced ? 1 : [.55,1,.55]}}
              transition={{duration: 1.5, repeat: Infinity}}>Thinking…</motion.span>}</div>
          {turn === last && turn.card?.kind === "menu" && turn.card.canAdd &&
            <div className="actions consent">
              {turn.card.dishes.map((dish, index, list) =>
                <button key={dish.id} disabled={disabled || offline} value={dish.id}
                  aria-label={list.length === 1 ? "Add to cart" : "Add " + dish.name + " to cart"}
                  onClick={event => void submit("Add " + event.currentTarget.value, undefined)}>
                  {list.length === 1 ? "Add to cart" : "Add #" + (index + 1)}
                </button>)}
            </div>}
          {turn === last && shown && <Consent proposal={proposal} second={!!cart.pending?.challenge}
            disabled={disabled} reply={message => void submit(message, shown)}/>}
        </motion.article>)}
      </motion.div>}
      <motion.div className="dock" layout={reduced ? false : "position"}
        transition={{layout: {duration: .45, ease: [.22, .68, .23, 1]}}}>
        {error && <p role="alert">{error}</p>}
        <LiveCart cart={cart} limit={limit} offline={offline}/>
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
      </motion.div>
      {!active && browse}
    </section>
  </div>;
}
