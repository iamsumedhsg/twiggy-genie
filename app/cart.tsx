"use client";

import { ShoppingBag, X } from "lucide-react";
import { createContext, useContext, useEffect, useRef, useState, type ReactNode, type Dispatch, type SetStateAction } from "react";
import type { Command, View, Result } from "../lib/commerce";
import { useRequest } from "./request";
import { deliveryChanged } from "./orders/floating";
import Tracker from "./orders/tracker";

type CartState = {
  view: View;
  setView: Dispatch<SetStateAction<View>>;
  add: (id: string, restaurant: string) => Promise<void>;
  busy: boolean;
  openCart: () => void;
};
const CartContext = createContext<CartState | null>(null);
export function useCart() {
  const cart = useContext(CartContext);
  if (!cart) throw new Error("Missing cart provider");
  return cart;
}

export default function CartProvider({initial, children}: {initial: View; children: ReactNode}) {
  const [view, setView] = useState(initial);
  const [opened, setOpened] = useState(false);
  const [closing, setClosing] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const { send, pending, message, setMessage } = useRequest();
  const { cart, items, orders, pending: preview } = view;
  const count = items.reduce((sum, item) => sum + item.quantity, 0);
  const { version, rules } = cart;
  const [expired, setExpired] = useState("");
  const [swap, setSwap] = useState<{ version: number; summary: NonNullable<Result["quote"]> }>();

  function show() {
    setClosing(false);
    setOpened(true);
    if (!dialog.current?.open) dialog.current?.showModal();
  }
  function openCart() {
    if (location.hash !== "#cart") history.replaceState(history.state, "", "#cart");
    show();
    void run({action:"view"});
  }
  function close() {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) dialog.current?.close();
    else setClosing(true);
  }
  function reset() {
    setOpened(false);
    setClosing(false);
    setSwap(undefined);
    setMessage("");
    if (["#cart","#orders"].includes(location.hash)) history.replaceState(history.state, "", location.pathname + location.search);
    trigger.current?.focus({preventScroll:true});
  }
  useEffect(() => {
    function followHash() {
      if (location.hash === "#cart" || location.hash === "#orders") {
        show();
        if (location.hash === "#orders") requestAnimationFrame(() => document.getElementById("orders")?.scrollIntoView());
      }
    }
    followHash();
    window.addEventListener("hashchange",followHash);
    return () => window.removeEventListener("hashchange",followHash);
  }, []);
  useEffect(() => {
    if (opened || !message || pending) return;
    const timeout = setTimeout(() => setMessage(""), 3600);
    return () => clearTimeout(timeout);
  }, [opened, message, pending, setMessage]);
  useEffect(() => {
    if (!preview) return;
    const timer = setTimeout(() => setExpired(preview.id), Math.max(0, new Date(preview.expires).getTime() - Date.now()));
    return () => clearTimeout(timer);
  }, [preview]);
  async function add(id: string, restaurant: string) {
    if (!items.length || items[0].restaurant_id === restaurant) {
      return edit(id, 1 + (items.find(i => i.id === id)?.quantity ?? 0));
    }
    setSwap(undefined);
    const response: Result | undefined = await send("commerce", {action: "quote", version, lines: [{id, quantity: 1}]});
    if (response?.quote) {
      show();
      setSwap({version, summary:response.quote});
      requestAnimationFrame(() => document.getElementById("switch-restaurant")?.scrollIntoView({block:"center"}));
    }
  }
  async function run(input: Command) {
    setSwap(undefined);
    const result: Result | undefined = await send("commerce", input);
    if (!result) return;

    if (result.order) deliveryChanged();
    const fresh = result.cart ? result : await send("commerce", { action: "view" });
    if (!fresh) return;
    setView(old => old.cart.version > fresh.cart.version ? old : fresh);
    const target = result.order ? "orders" : input.action === "preview" || result.challenge ? "review" : "";
    if (target) requestAnimationFrame(() => document.getElementById(target)?.scrollIntoView({block: "start"}));
    setMessage(
      result.declined
        ? "Declined. Your cart is saved."
        : result.challenge
          ? "Over ₹2,000. Confirm a second time to place this order."
          : result.order
            ? "Order confirmed. Track delivery below."
            : input.action === "preview"
              ? "Review your order below."
              : input.action === "view"
                ? ""
                : "Cart updated.",
    );
  }
  const edit = (id: string, quantity: number) =>
    run({ action: "edit", version, changes: [{ id, quantity }] });
  return <CartContext.Provider value={{view, setView, add, busy:pending, openCart}}>
    {children}
    {!opened && message && !pending && <div className="feedback cart-toast" role="status">{message}</div>}
    <button type="button" className="cart-float" ref={trigger} onClick={openCart}
      aria-label={"Your cart, " + count + (count === 1 ? " item, ₹" : " items, ₹") + view.total} disabled={pending} aria-haspopup="dialog" aria-expanded={opened} aria-controls="cart-drawer">
      <span className="bag"><ShoppingBag aria-hidden size={21}/>{count > 0 && <b key={count}>{count}</b>}</span>
      <span>Your cart</span>
      {count > 0 && <strong key={view.total}>₹{view.total}</strong>}
    </button>
    <dialog id="cart-drawer" aria-labelledby="cart-title" ref={dialog} data-closing={closing}
      onCancel={e => {e.preventDefault(); close();}} onClose={reset}
      onAnimationEnd={e => {if (closing && e.animationName === "drawer-out" && e.target === e.currentTarget) dialog.current?.close();}}
      onClick={e => {
        if (e.target !== e.currentTarget) return;
        const box = e.currentTarget.getBoundingClientRect();
        if (e.clientX < box.left || e.clientY < box.top || e.clientX > box.right || e.clientY > box.bottom) close();
      }}>
      <header className="basket-title">
        <ShoppingBag aria-hidden size={23}/><h2 id="cart-title">Your cart</h2>
        <button type="button" aria-label="Close cart" onClick={close}><X aria-hidden size={20}/></button>
      </header>
      {opened && <div className="basket-scroll">
        <div className="feedback" role="status">{pending ? "" : message}</div>
        <fieldset disabled={pending} className="cart" id="cart">
          {!items.length ? <div className="basket-empty"><ShoppingBag aria-hidden size={36}/><p>Your cart is empty.</p><a href="/discover" onClick={event => {if (location.pathname === "/discover") {event.preventDefault(); close();}}}>Browse dishes</a></div> : <strong>{items[0].restaurant}</strong>}
          {swap && <div className="review" id="switch-restaurant">
            <h3>Switch to {swap.summary.items[0].restaurant}?</h3>
            <p>Replace your cart from {items[0].restaurant} with one {swap.summary.items[0].name} for ₹{swap.summary.total}?</p>
            <div className="actions">
              <button onClick={() => run({action:"replace", version:swap.version,
                lines:swap.summary.items.map(({id,quantity,price}) => ({id,quantity,price}))})}>Replace cart</button>
              <button onClick={close}>Keep cart</button>
            </div>
          </div>}
          {items.map((d) => (
            <form
              className="dish"
              key={d.id + "-" + version}
              onSubmit={(e) => {
                e.preventDefault();
                edit(d.id, Number(new FormData(e.currentTarget).get("quantity")));
              }}
            >
              <div className="basket-item">
                <div><strong>{d.name}</strong><small>{d.id} · ₹{d.price} each</small></div>
                <b>₹{d.quantity*d.price}</b>
              </div>
              <div className="actions quantity-tools">
                <button type="button" aria-label={"Decrease " + d.name} onClick={() => edit(d.id,d.quantity-1)}>−</button>
                <input aria-label="Quantity" type="number" min="0" required name="quantity" defaultValue={d.quantity} />
                <button type="button" aria-label={"Increase " + d.name} onClick={() => edit(d.id,d.quantity+1)}>+</button>
                <button>Update</button>
                <button type="button" onClick={() => edit(d.id, 0)}>
                  Remove
                </button>
              </div>
            </form>
          ))}
          {items.length > 1 && (
            <button
              onClick={() =>
                run({ action: "edit", version, changes: items.map((d) => ({ id: d.id, quantity: 0 })) })
              }
            >
              Empty cart
            </button>
          )}
          <div className="total">
            <strong>Total</strong>
            <span>₹{view.total}</span>
          </div>
          {items.length > 0 && <>
            <p>Deliver to {view.address} · <a href="/profile?review=address">Change address</a></p>
            <p>Delivery in about {Math.ceil(view.eta)} min · No extra fees</p>
            <p>{view.total > view.budget ? "Over budget by ₹" + (view.total - view.budget) : "₹" + (view.budget - view.total) + " left in your budget"}</p>
          </>}
          <details>
            <summary>
              Order limits {rules.spend && "· ₹" + rules.spend}{" "}
              {rules.minutes && "· " + rules.minutes + " min"}
            </summary>
            <form
              key={version}
              onSubmit={(e) => {
                e.preventDefault();
                const data = new FormData(e.currentTarget);
                run({
                  action: "restrict",
                  version,
                  spend: Number(data.get("spend")) || null,
                  minutes: Number(data.get("minutes")) || null,
                });
              }}
            >
              <label>
                Max total (₹)
                <input name="spend" type="number" min="1" defaultValue={rules.spend ?? ""} />
              </label>
              <label>
                Max minutes
                <input name="minutes" type="number" min="1" defaultValue={rules.minutes ?? ""} />
              </label>
              <p>Limits stay active after checkout. Leave blank to remove.</p>
              <button>Save limits</button>
            </form>
          </details>
          <div className="actions">
            <button className="preview-button" disabled={!items.length} onClick={() => run({ action: "preview", version })}>
              Preview order
            </button>
            <button onClick={() => run({ action: "view" })}>Refresh</button>
          </div>
          {preview && expired === preview.id && <div className="review">
            <p role="alert">This preview expired. Review the latest details before confirming.</p>
            <button onClick={() => run({action:"preview", version})}>Get fresh preview</button>
          </div>}
          {preview && expired !== preview.id && (
            <form
              className="review" id="review"
              key={preview.id + (preview.challenge ?? "")}
              onSubmit={(e) => {
                e.preventDefault();
                run({
                  action: "place",
                  confirmation: preview.id,
                  accept: true,
                  warnings: new FormData(e.currentTarget).has("warnings"),
                  challenge: preview.challenge ?? undefined,
                });
              }}
            >
              <h3>Order preview</h3>
              <p>Simulated order · No payment required</p>
              <small>Diet and declared allergens checked at preview</small>
              {preview.summary.items.map((d) => (
                <p key={d.id}>
                  {d.quantity} × {d.name} ({d.id}) · ₹{d.quantity * d.price}
                </p>
              ))}
              <strong>
                ₹{preview.summary.total} · {Math.ceil(preview.summary.eta)} min
              </strong>
              <p>{preview.summary.address}</p>
              <small>Confirm by {new Date(preview.expires).toLocaleTimeString("en-IN", {timeZone:"Asia/Kolkata"})} IST</small>
              {preview.summary.warnings.length > 0 && (
                <>
                  <p>{preview.summary.warnings.join(" ")}</p>
                  <label>
                    <input type="checkbox" name="warnings" required /> I accept the warnings
                  </label>
                </>
              )}
              {preview.challenge && <p>Above ₹2,000. Confirm again to place this order.</p>}
              <div className="actions">
                <button>{preview.challenge ? "Confirm again" : "Place order"}</button>
                <button type="button" onClick={() => run({ action: "decline", confirmation: preview.id })}>
                  Decline
                </button>
              </div>
            </form>
          )}
          {orders.length > 0 && <section id="orders">
            <h3>Recent orders</h3>
            <Tracker key={orders[0].id} initial={orders} refreshCart={() => {
              void run({action:"view"});
              document.getElementById("cart")?.scrollIntoView();
            }}/>
            <a href="/orders">View all orders</a>
          </section>}
        </fieldset>
      </div>}
    </dialog>
  </CartContext.Provider>;
}
