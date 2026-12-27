import { useCart } from "../cart";
﻿import { motion, useReducedMotion } from "framer-motion";
import { Check, ChevronDown, Clock3, Flame, MapPin, ReceiptText, ShoppingBag, Star, Truck, X } from "lucide-react";
import type { ChatCard } from "../../lib/agents/cards";
import type { View } from "../../lib/commerce";

export function ResultCard({ card, orders }: { card: ChatCard; orders: View["orders"] }) {
  if (card.kind === "order") {
    const id = card.id;
    card = { ...card, status: orders.find(o => o.id === id)?.status ?? card.status };
  }
  const reduced = useReducedMotion();
  return <motion.section className={"result-card " + card.kind + "-result"}
    initial={reduced ? false : { opacity: 0, y: 5 }}
    animate={{ opacity: 1, y: 0 }} transition={{ duration: .22, ease: "easeOut" }}>
    {card.kind === "menu" ? card.dishes.map((dish, i) =>
      <div key={dish.id} className="pick">
        <div className="card-row"><small>{card.dishes.length > 1 && (i + 1) + ". "}{dish.restaurant}</small>
          <small><Star size={13} fill="currentColor"/>{dish.rating}</small></div>
        <div className="card-row"><h3>{dish.name}</h3><strong>₹{dish.price}</strong></div>
        <div className="dish-meta"><span>{dish.veg_type}</span><Clock3 size={14}/>{Math.ceil(dish.eta)} min
          <Flame size={14}/>Spice {dish.spice_level}/5 <code>{dish.id}</code></div>
        {!!dish.allergens.length && <small>Contains {dish.allergens.join(", ")}</small>}
      </div>) : card.kind === "order" ? <>
      <div className="card-row"><h3><Truck size={18}/>Order status</h3><strong>{card.status.replaceAll("_", " ")}</strong></div>
      {card.status !== "CANCELLED" && <div className="order-path" aria-hidden>
        {["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED"].map((status, i, list) =>
          <span key={status} className={i <= list.indexOf(card.status) ? "reached" : ""}/>)}
      </div>}
      <small>Order ID {card.id}</small>
      <a href={"/orders?id=" + card.id}>Track delivery</a>
    </> : <>
      <div className="card-row"><h3>{card.kind === "preview" ? <><ReceiptText size={18}/>Order preview</> :
        <><ShoppingBag size={18}/>{card.title}</>}</h3>
        {!!card.basket.items.length && <small><Clock3 size={14}/>{Math.ceil(card.basket.eta)} min</small>}</div>
      {card.basket.items.map(item => <div className="card-row basket-line" key={item.id}>
        <span>{item.quantity} × {item.name}</span><b>₹{item.quantity * item.price}</b>
      </div>)}
      {!card.basket.items.length && <small>Your cart is empty.</small>}
      <div className="card-row receipt-total">Total <strong>₹{card.basket.total}</strong></div>
      {card.kind === "preview" && <>
        <small><MapPin size={15}/>{card.address}</small>
        {card.warnings.map(w => <p className="warning" key={w}>{w}</p>)}
      </>}
    </>}
    {card.note.trim() && <p className="card-note">{card.note.trim()}</p>}
  </motion.section>;
}

export function Consent({ second, disabled, reply, proposal }: {
  proposal?: string;
  second: boolean; disabled: boolean; reply: (message: string) => void;
}) {
  return <div className="actions consent">
    <button disabled={disabled} onClick={() => reply("yes")}><Check size={16}/>
      {proposal ?? (second ? "Yes, confirm again" : "Yes, place order")}</button>
    <button disabled={disabled} onClick={() => reply("no")}><X size={16}/>Decline</button>
  </div>;
}

export function LiveCart({ cart, limit, offline }: { cart: View; limit?: string; offline: boolean }) {
  const { minutes, allergens, diets } = cart.cart.rules;
  const count = cart.items.reduce((n, item) => n + item.quantity, 0);
  const {openCart} = useCart();
  const order = cart.orders[0];
  const reduced = useReducedMotion();
  return <aside className="cart" aria-label="Your cart">
    {offline && <small role="alert">Cart refresh failed. Check your connection.</small>}
    <details>
      <summary><ShoppingBag size={16}/>
        <span>{count ? count + (count === 1 ? " item" : " items") : "Empty cart"}</span>
        <motion.strong className="total" key={cart.total} initial={reduced ? false : { opacity: .45 }}
          animate={{opacity: 1}}>₹{cart.total}</motion.strong>
        {count > 0 && <small>· {Math.ceil(cart.eta)} min</small>}
        <ChevronDown className="expand-cart" size={16}/>
      </summary>
      <div className="cart-body">
        {!count && <small>Your cart is empty.</small>}
        {cart.items.map(item => <div className="card-row" key={item.id}>
          <span>{item.quantity} × {item.name}</span><b>₹{item.quantity * item.price}</b>
        </div>)}
        {order && <a href={"/orders?id=" + order.id}>{order.status} · Order ID {order.id}</a>}
        {limit && <span>Order limit {limit}</span>}
        {minutes != null && <span>Within {minutes} min</span>}
        <button type="button" onClick={openCart}>Edit cart</button>
      </div>
    </details>
    {(allergens.length > 0 || diets.length > 0) && <div className="limits">
      <a href="/profile?review=limits">Save dietary preferences</a>
    </div>}
  </aside>;
}
