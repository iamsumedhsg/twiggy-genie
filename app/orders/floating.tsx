"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { Bike, ChefHat, CircleCheck, PackageCheck, ReceiptText } from "lucide-react";
import type { Receipt } from "../../lib/commerce";

export const steps = [
  ["PLACED", "Order placed", ReceiptText],
  ["ACCEPTED", "Accepted", PackageCheck],
  ["PREPARING", "Preparing", ChefHat],
  ["OUT_FOR_DELIVERY", "Out for delivery", Bike],
  ["DELIVERED", "Delivered", CircleCheck],
] as const;
export const stage = (status: string) => steps.findIndex(([key]) => key === status);
export const done = (status: string) => status === "CANCELLED" || status === "DELIVERED";
type State = Pick<Receipt, "id" | "status">;
const Delivery = createContext<{ updates: Record<string,string>; offline: boolean }>({ updates:{}, offline:false });
export const useDelivery = () => useContext(Delivery);

// Share an invalidation only. Each tab checks its own authenticated session.
export function deliveryChanged() {
  window.dispatchEvent(new Event("delivery-change"));
  if ("BroadcastChannel" in window) {
    const channel = new BroadcastChannel("twiggy-delivery");
    channel.postMessage("refresh");
    channel.close();
  }
}

export default function DeliveryProvider({ initial, children }: { initial: State[]; children: ReactNode }) {
  const [orders, setOrders] = useState(initial.filter(o => !done(o.status)));
  const [offline, setOffline] = useState(false);
  const [updates, setUpdates] = useState<Record<string,string>>({});
  useEffect(() => {
    let ids = initial.map(o => o.id);
    let timer: ReturnType<typeof setTimeout>;
    let request: AbortController | undefined;
    const channel = typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel("twiggy-delivery");
    async function poll() {
      clearTimeout(timer);
      request?.abort();
      if (document.hidden) return;
      const controller = request = new AbortController();
      try {
        const response = await fetch("/api/account/delivery", {
          method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify(ids),
          signal:AbortSignal.any([controller.signal, AbortSignal.timeout(8000)]),
        });
        if (controller.signal.aborted) return;
        if (response.status === 401) return window.location.replace("/login");
        if (!response.ok) throw Error();
        const rows: State[] = await response.json();
        if (controller.signal.aborted) return;
        const active = rows.filter(row => !done(row.status));
        ids = active.map(row => row.id);
        setOrders(active);
        setUpdates(old => ({...old, ...Object.fromEntries(rows.map(row => [row.id, row.status]))}));
        setOffline(false);
      } catch {
        if (controller.signal.aborted) return;
        setOffline(true);
      }
      timer = setTimeout(poll, ids.length ? 4000 : 12000);
    }
    void poll();
    channel?.addEventListener("message", poll);
    window.addEventListener("delivery-change", poll);
    window.addEventListener("online", poll);
    window.addEventListener("pageshow", poll);
    document.addEventListener("visibilitychange", poll);
    return () => {
      clearTimeout(timer);
      request?.abort();
      channel?.close();
      window.removeEventListener("delivery-change", poll);
      window.removeEventListener("online", poll);
      window.removeEventListener("pageshow", poll);
      document.removeEventListener("visibilitychange", poll);
    };
  }, [initial]);

  const order = orders[0];
  const current = order && stage(order.status);
  const step = order && steps[current];
  const Icon = step?.[2];
  return <Delivery.Provider value={{updates,offline}}>
    {children}
    {step && Icon && <a className="delivery-float" href={"/orders?id=" + order.id}
      aria-label={"Track current order · " + step[1] + (orders.length > 1 ? " · " + orders.length + " active" : "")}>
      <span className="delivery-ring" style={{background: "conic-gradient(var(--amber) " + (current+1)*20 + "%, var(--line) 0)"}}>
        <span><Icon size={21} aria-hidden/></span>
        {orders.length > 1 && <b>{orders.length}</b>}
      </span>
      <span aria-live="polite">{offline ? "Reconnecting…" : step[1]}</span>
    </a>}
  </Delivery.Provider>;
}
