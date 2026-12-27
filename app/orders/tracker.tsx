"use client";

import { useEffect, useState } from "react";
import { Bike, Check, ChefHat, CircleCheck, MapPin, PackageCheck, ReceiptText } from "lucide-react";
import type { Receipt, Result, View } from "../../lib/commerce";
import { useRequest } from "../request";

const steps = [
  ["PLACED", "Order placed", ReceiptText],
  ["ACCEPTED", "Accepted", PackageCheck],
  ["PREPARING", "Preparing", ChefHat],
  ["OUT_FOR_DELIVERY", "Out for delivery", Bike],
  ["DELIVERED", "Delivered", CircleCheck],
] as const;
const stage = (status: string) => steps.findIndex(([key]) => key === status);
const done = (status: string) => status === "CANCELLED" || status === "DELIVERED";
type State = Pick<Receipt, "id" | "status">;
type Proposal = { version: number; replacing: boolean; summary: NonNullable<Result["quote"]> };

export default function Tracker({ initial, selected, compact = false, refreshCart }: {
  initial: Receipt[]; selected?: string; compact?: boolean; refreshCart?: () => void;
}) {
  const [focus, select] = useState(selected ?? initial.find(o => !done(o.status))?.id ?? initial[0]?.id);
  const [updates, setUpdates] = useState<Record<string, string>>({});
  const [offline, setOffline] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [proposal, setProposal] = useState<Proposal>();
  const { send, message, pending, setMessage } = useRequest();
  function advance(rows: State[]) {
    setUpdates(old => {
      const next = {...old};
      for (const {id, status} of rows) {
        if (!done(old[id]) && (status === "CANCELLED" || stage(status) > stage(old[id]))) next[id] = status;
      }
      return next;
    });
  }
  const orders = initial.map(o => {
    const status = updates[o.id];
    return !done(o.status) && (status === "CANCELLED" || stage(status) > stage(o.status)) ? {...o, status} : o;
  });
  const active = orders.filter(o => !done(o.status)).map(o => o.id).join(",");
  useEffect(() => {
    if (!active) return;
    let disposed = false;
    let running = false;
    async function poll() {
      if (document.hidden || running) return;
      running = true;
      try {
        const res = await fetch("/api/account/delivery", { method: "POST", headers: {"Content-Type":"application/json"},
          body: JSON.stringify(active.split(",")), signal: AbortSignal.timeout(8000) });
        if (disposed) return;
        if (res.status === 401) return window.location.replace("/login");
        if (!res.ok) throw Error();
        const rows: State[] = await res.json();
        if (!disposed) { advance(rows); setOffline(false); }
      } catch {
        if (!disposed) setOffline(true);
      } finally { running = false; }
    }
    void poll();
    const timer = setInterval(poll, 4000);
    window.addEventListener("online", poll);
    document.addEventListener("visibilitychange", poll);
    return () => {
      disposed = true;
      clearInterval(timer);
      window.removeEventListener("online", poll);
      document.removeEventListener("visibilitychange", poll);
    };
  }, [active]);
  const order = orders.find(o => o.id === focus) ?? orders[0];
  if (!order) return null;
  const progress = stage(order.status);
  const canCancel = progress === 0 || progress === 1;
  function choose(id: string) {
    select(id);
    setConfirm(false);
    setProposal(undefined);
    setMessage("");
  }
  async function cancel() {
    const result = await send("commerce", {action: "cancel", order: order.id});
    if (result?.order) advance([result.order]);
    setConfirm(false);
  }
  async function repeat() {
    const view: View | undefined = await send("commerce", {action: "view"});
    if (!view) return;
    const version = view.cart.version;
    const lines = order.items.map(({id, quantity}) => ({id, quantity}));
    const result: Result | undefined = await send("commerce", {action: "quote", version, lines});
    if (result?.quote) setProposal({version, replacing: !!view.items.length, summary: result.quote});
  }
  async function fill({version, summary}: Proposal) {
    const lines = summary.items.map(({id, quantity, price}) => ({id, quantity, price}));
    const result = await send("commerce", {action:"replace", version, lines});
    setProposal(undefined);
    if (!result) return;
    if (refreshCart) refreshCart();
    else window.location.assign("/discover#cart");
  }
  const list = orders.map(o => <article className="dish" key={o.id}>
    <div className="order-line"><strong>{o.items[0]?.restaurant}</strong><b>₹{o.total}</b></div>
    <small><span>{o.status}</span> · {new Date(o.placed).toLocaleString("en-IN", {timeZone:"Asia/Kolkata"})} IST</small>
    {compact && o.items.map(d => <div key={d.id}>{d.quantity} × {d.name}</div>)}
    <p>Order ID {o.id}</p>
    {compact ? <a href={"/orders?id=" + o.id}>View delivery</a> :
      <button disabled={pending} onClick={() => {
        choose(o.id);
        requestAnimationFrame(() => document.getElementById("delivery-progress")?.scrollIntoView({block:"start"}));
      }}>Track</button>}
  </article>);
  if (compact) return <>{active && offline && <p role="alert">Reconnecting to delivery updates…</p>}{list}</>;
  return <div className="delivery">
    <div id="delivery-progress" className="delivery-top">
      <div><small>Delivery · #{order.id.slice(0,8).toUpperCase()}</small>
        <h2 aria-live="polite">{progress < 0 ? "Order cancelled" : steps[progress][1]}</h2>
      </div>
      {!done(order.status) && <span>{Math.ceil(order.eta)} min <small>at checkout</small></span>}
    </div>
    {active && offline && <p role="alert">Delivery updates interrupted. Reconnecting…</p>}
    {progress >= 0 && <ol aria-label="Delivery progress">
      {steps.map(([key,label,Icon],i) => <li key={key} aria-current={progress === i ? "step" : undefined}
        className={i <= progress ? "reached" : ""}>
        <span>{i < progress ? <Check/> : <Icon/>}</span>{label}
      </li>)}
    </ol>}
    <small>Simulated delivery · {done(order.status) ? "Final status" : "Updates automatically"}</small>
    <h3>{order.items[0]?.restaurant}</h3>
    <p className="destination"><MapPin size={18}/>{order.address}</p>
    {order.items.map(d => <div className="order-line" key={d.id}><span>{d.quantity} × {d.name}</span><b>₹{d.quantity*d.price}</b></div>)}
    <div className="order-line bill">Order total <b>₹{order.total}</b></div>
    {!canCancel && !done(order.status) && <p>Preparation has started. Cancellation is closed.</p>}
    <fieldset disabled={pending}>
      <div className="actions">
        <button onClick={() => {setConfirm(false); void repeat();}}>Order again</button>
        {canCancel && !confirm && <button onClick={() => {setProposal(undefined); setConfirm(true);}}>Cancel order</button>}
      </div>
      {confirm && canCancel && <div className="review">
        <p>Cancel this order from {order.items[0]?.restaurant}?</p>
        <div className="actions"><button onClick={cancel}>Confirm cancellation</button>
        <button onClick={() => setConfirm(false)}>Keep order</button></div>
      </div>}
      {proposal && <div className="review">
        <h3>{proposal.replacing ? "Replace your current cart?" : "Add to your cart?"}</h3>
        {proposal.summary.items.map(d => <p key={d.id}>{d.quantity} × {d.name} · ₹{d.quantity*d.price}</p>)}
        <p>Current total ₹{proposal.summary.total} · {Math.ceil(proposal.summary.eta)} min · {proposal.summary.address}</p>
        {proposal.summary.warnings.map(w => <p key={w}>{w}</p>)}
        <p>Review and confirm separately at checkout.</p>
        <div className="actions"><button onClick={() => fill(proposal)}>{proposal.replacing ? "Replace cart" : "Fill cart"}</button>
        <button onClick={() => setProposal(undefined)}>Dismiss</button></div>
      </div>}
    </fieldset>
    {message && <p role="status">{message}</p>}
    <h3>Order history</h3>
    {list}
  </div>;
}
