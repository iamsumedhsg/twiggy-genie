"use client";

import { ChevronLeft, ChevronRight, ShoppingBag, SlidersHorizontal, MapPin, Plus } from "lucide-react";
import { deliveryChanged } from "../orders/floating";
import Tracker from "../orders/tracker";
import { useEffect, useState } from "react";
import type { Command, View, Result } from "../../lib/commerce";
import type { Filters } from "../../lib/menu";
import { centres } from "../../lib/profile";
import { Logout, useRequest } from "../request";

export default function Kitchen({ initial, city, initialMenu }: { initialMenu: Result["menu"]; initial: View; city: string }) {
  const [view, setView] = useState(initial);
  const [menu, setMenu] = useState(initialMenu);
  const [search, setSearch] = useState(0);
  const { send, pending, message, setMessage } = useRequest();
  const { cart, items, orders, pending: preview } = view;
  const { version, rules } = cart;
  const [expired, setExpired] = useState("");
  const [swap, setSwap] = useState<{ version: number; summary: NonNullable<Result["quote"]> }>();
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
      setSwap({version, summary:response.quote});
      requestAnimationFrame(() => document.getElementById("switch-restaurant")?.scrollIntoView({block:"center"}));
    }
  }
  async function run(input: Command) {
    setSwap(undefined);
    const result: Result | undefined = await send("commerce", input);
    if (!result) return;
    if (result.menu) {
      setSearch(n => n + 1);
      return setMenu(result.menu);
    }
    if (result.order) deliveryChanged();
    const fresh = result.cart ? result : await send("commerce", { action: "view" });
    if (!fresh) return;
    setView(fresh);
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
                ? "Cart refreshed."
                : "Cart updated.",
    );
  }
  const edit = (id: string, quantity: number) =>
    run({ action: "edit", version, changes: [{ id, quantity }] });
  return (
    <>
      <div className="feedback" role="status">
        {message}
      </div>
      <fieldset disabled={pending} className="kitchen">
        <section id="discover">
          <div className="heading">
            <h1>Discover</h1>
            <span><MapPin size={16} aria-hidden/>Delivery to {city}</span>
            <a href="#cart"><ShoppingBag size={18} aria-hidden/>View cart ({items.reduce((n, i) => n + i.quantity, 0)})</a>
          </div>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              const data = new FormData(event.currentTarget);
              const filters: Filters = {};
              for (const [key, value] of data)
                if (value) {
                  Object.assign(filters, {
                    [key]:
                      key === "veg" || key === "open"
                        ? value === "yes"
                        : ["city", "text", "cuisine"].includes(key)
                          ? value
                          : Number(value),
                  });
                }
              run({ action: "search", filters });
            }}
          >
            <div className="search">
              <input aria-label="Dish name or ID" name="text" placeholder="Search by dish name or ID" />
              <button>Search menu</button>
            </div>
            <details>
              <summary><SlidersHorizontal size={16} aria-hidden/> Filters</summary>
              <div className="filters">
                <label>
                  City
                  <select name="city" defaultValue={city}>
                    {Object.keys(centres).map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Cuisine
                  <input name="cuisine" placeholder="Any cuisine" />
                </label>
                <label>
                  Diet
                  <select name="veg">
                    <option value="">All dishes</option>
                    <option value="yes">Veg</option>
                    <option value="no">Egg or meat</option>
                  </select>
                </label>
                <label>
                  Availability
                  <select name="open">
                    <option value="">All places</option>
                    <option value="yes">Open now</option>
                  </select>
                </label>
              </div>
              <strong>Spice, price, rating & delivery</strong>
                <div className="filters">
                  <label>
                    Min spice
                    <input name="minSpice" type="number" min="0" max="5" />
                  </label>
                  <label>
                    Max spice
                    <input name="maxSpice" type="number" min="0" max="5" />
                  </label>
                  <label>
                    Max price (₹)
                    <input name="maxPrice" type="number" min="0" />
                  </label>
                  <label>
                    Min dish rating
                    <input name="minRating" type="number" min="0" max="5" step=".1" />
                  </label>
                  <label>
                    Max ETA (min)
                    <input name="maxEta" type="number" min="0" />
                  </label>
                </div>
            </details>
          </form>
          {menu?.length === 0 && <p>No dishes match. Try fewer filters.</p>}
          <div key={search} className="results" aria-label="Restaurants" role="region" tabIndex={0}>
            {menu?.map(group => <Restaurant key={group.id} group={group}
              add={id => add(id, group.id)} />)}
          </div>
        </section>
        <section className="panel cart" aria-labelledby="cart">
          <div className="heading" id="cart"><h2>Your cart</h2><a href="#discover">Back to menu</a></div>
          {!items.length ? <p>Your cart is empty.</p> : <strong>{items[0].restaurant}</strong>}
          {swap && <div className="review" id="switch-restaurant">
            <h3>Switch to {swap.summary.items[0].restaurant}?</h3>
            <p>Replace your cart from {items[0].restaurant} with one {swap.summary.items[0].name} for ₹{swap.summary.total}?</p>
            <div className="actions">
              <button onClick={() => run({action:"replace", version:swap.version,
                lines:swap.summary.items.map(({id,quantity,price}) => ({id,quantity,price}))})}>Replace cart</button>
              <button onClick={() => setSwap(undefined)}>Keep cart</button>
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
              {d.name} · {d.id} · ₹{d.price} × {d.quantity}
              <label>
                Quantity
                <input type="number" min="0" required name="quantity" defaultValue={d.quantity} />
              </label>
              <div className="actions quantity-tools">
                <button type="button" aria-label={"Decrease " + d.name} onClick={() => edit(d.id,d.quantity-1)}>−</button>
                <b>{d.quantity} × ₹{d.price} = ₹{d.quantity*d.price}</b>
                <button type="button" aria-label={"Increase " + d.name} onClick={() => edit(d.id,d.quantity+1)}>+</button>
              </div>
              <div className="actions">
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
            <button disabled={!items.length} onClick={() => run({ action: "preview", version })}>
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
        </section>
      </fieldset>
      <footer><Logout /></footer>
    </>
  );
}

type Group = NonNullable<Result["menu"]>[number];

export function Restaurant({ group, add }: { group: Group; add?: (id: string) => void }) {
  const [start, setStart] = useState(0);
  const r = group.items[0];
  const count = group.items.length;
  return <article className="restaurant">
    <div className="venue">
      <small className={r.is_open ? "open" : ""}>{r.is_open ? "Open" : "Closed"} · ★ {r.stars}</small>
      <h3>{r.restaurant}</h3>
      <p>{r.cuisine} · {r.city}</p>
      {count > 3 && <div className="pager">
        <button aria-label={"Previous dishes at " + r.restaurant} disabled={!start}
          onClick={() => setStart(start - 3)}><ChevronLeft size={16}/></button>
        <small>{start / 3 + 1} / {Math.ceil(count / 3)}</small>
        <button aria-label={"More dishes at " + r.restaurant} disabled={start + 3 >= count}
          onClick={() => setStart(start + 3)}><ChevronRight size={16}/></button>
      </div>}
    </div>
    {group.items.slice(start, start + 3).map(d =>
      <div className="food" key={d.id}>
        <span className={"diet " + d.veg_type}>{d.veg_type}{d.jain_friendly && " · Jain"}</span>
        <strong>{d.name}</strong>
        <small>★ {d.rating} · {Math.ceil(d.eta)} min · Spice {d.spice_level}</small>
        {d.allergens.length > 0 && <small>Contains {d.allergens.join(", ")}</small>}
        <div className="cost">
          <b>₹{d.price}</b>
          <button disabled={!add || !d.is_open} aria-label={"Add " + d.id} title={"Add " + d.name} onClick={() => add?.(d.id)}>
            <Plus size={15} aria-hidden/> Add
          </button>
        </div>
        <small className="identifier">{d.id}</small>
      </div>
    )}
  </article>;
}
