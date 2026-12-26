"use client";

import { useState, useCallback, useEffect, useRef } from "react";
import { cap, display, type Price } from "../../lib/agents/reconcile";
import Chat from "./chat";
import type { Draft } from "../../lib/agents/state";
import type { Command, View, Result } from "../../lib/commerce";
import type { Filters } from "../../lib/menu";
import { centres } from "../../lib/profile";
import { useRequest } from "../request";

export default function Kitchen({ initial, city }: { initial: View; city: string }) {
  const [price, setPrice] = useState<Price>();
  const [memory, setMemory] = useState<Draft>();
  const [view, setView] = useState(initial);
  const [menu, setMenu] = useState<Result["menu"]>();
  const { submit, pending, message, setMessage } = useRequest();
  const [refusal, setRefusal] = useState<{ version: number; error: string }>();
  const [syncError, setSyncError] = useState("");
  const { cart, items, orders, pending: preview } = view;
  const { version, rules } = cart;
  const draft = memory?.version === version ? memory : undefined;
  const requested = useRef(0);
  const completed = useRef(0);
  const [editing, setEditing] = useState(false);
  const syncCart = useCallback(async () => {
    const sequence = ++requested.current;
    try {
      const response = await fetch("/api/account/commerce", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "view" }),
      });
      if (response.status === 401) {
        window.location.replace("/login");
        return;
      }
      if (!response.ok) throw Error();
      const fresh: View = await response.json();
      // A slow connection can have several polls in flight. Only a newer
      // completed request can supersede this snapshot.
      if (sequence < completed.current) return;
      completed.current = sequence;
      setSyncError("");
      setView((old) => (fresh.cart.version >= old.cart.version ? fresh : old));
      return fresh;
    } catch {
      if (sequence < completed.current) return;
      completed.current = sequence;
      setSyncError("Cart sync interrupted. Refresh to retry.");
    }
  }, []);
  const refresh = useCallback(async () => {
    await syncCart();
  }, [syncCart]);
  useEffect(() => {
    const sync = () => {
      if (!document.hidden) void refresh();
    };
    const timer = setInterval(sync, 3000);
    window.addEventListener("online", sync);
    window.addEventListener("focus", sync);
    document.addEventListener("visibilitychange", sync);
    return () => {
      clearInterval(timer);
      window.removeEventListener("online", sync);
      window.removeEventListener("focus", sync);
      document.removeEventListener("visibilitychange", sync);
    };
  }, [refresh]);
  async function run(input: Command) {
    setEditing(true);
    setRefusal(undefined);
    try {
      const outcome = await submit("commerce", input);
      if (outcome.status !== "ok") {
        if (outcome.status === "refused" && "version" in input) {
          setMessage("");
          setRefusal({ version: input.version, error: outcome.error });
          if (outcome.reason === "stale") await syncCart();
        } else if (input.action !== "search") {
          await syncCart();
        }
        // A concurrent poll may have supplied the authoritative view instead.
        // The form is keyed by version and only survives an unchanged cart.
        return "reset";
      }
      const result: Result = outcome.result;
      if (result.menu) return setMenu(result.menu);
      const saved = await syncCart();
      if (!saved) return;
      if (input.action === "edit" && saved.cart.version !== result.version) {
        setMessage("Cart changed. Review the latest quantities.");
        return;
      }
      setMessage(
        result.declined
          ? "Declined. Your cart is saved."
          : result.challenge
            ? "Over ₹2,000. Confirm a second time to place this order."
            : result.order
              ? "Order " + result.order.status
              : input.action === "preview"
                ? "Review your order below."
                : input.action === "view"
                  ? "Cart refreshed."
                  : "Cart updated.",
      );
    } finally {
      setEditing(false);
    }
  }
  const edit = (id: string, quantity: number) =>
    run({ action: "edit", version, changes: [{ id, quantity }] });
  return (
    <>
      <div className="feedback" role="status">
        {refusal?.version === version ? refusal.error : message}
        {syncError && <div>{syncError}</div>}
      </div>
      <fieldset disabled={pending || editing} className="workspace kitchen">
        <Chat
          onPrice={setPrice}
          onDraft={setMemory}
          refresh={refresh}
          pending={preview?.challenge ?? preview?.id}
        />
        <section className="panel finder">
          <h2>Find a dish</h2>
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
            <label>
              Dish name or ID
              <input name="text" placeholder="Try Masala Dosa" />
            </label>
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
            <details>
              <summary>Spice, price, rating & delivery</summary>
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
            <div className="actions">
              <button>Search menu</button>
              <a href="#cart">View cart ({items.length})</a>
            </div>
          </form>
          {menu?.length === 0 && <p>No dishes match. Try fewer filters.</p>}
          <div className="results">
            {menu?.map(({ id, items: matches }) => {
              const r = matches[0];
              return (
                <article key={id}>
                  <h3>
                    {r.restaurant} · ★ {r.stars}
                  </h3>
                  {r.city} · {r.cuisine} · {r.is_open ? "Open" : "Closed"}
                  {matches.map((d) => (
                    <div className="dish" key={d.id}>
                      <strong>
                        {d.name} · ₹{d.price}
                      </strong>
                      <div>
                        {d.id} · {d.veg_type} {d.jain_friendly && "· Jain"} · Spice {d.spice_level} · ★{" "}
                        {d.rating} · {Math.ceil(d.eta)} min
                      </div>
                      {d.allergens.length > 0 && <div>Contains {d.allergens.join(", ")}</div>}
                      <button
                        disabled={!d.is_open}
                        onClick={() => edit(d.id, 1 + (items.find((i) => i.id === d.id)?.quantity ?? 0))}
                      >
                        Add {d.id}
                      </button>
                    </div>
                  ))}
                </article>
              );
            })}
          </div>
        </section>
        <section className="panel cart" aria-labelledby="cart">
          <aside className="receipt" aria-label="Draft receipt" aria-live="polite">
            <div>
              <strong>Draft receipt</strong>
              <small>THIS SESSION</small>
            </div>
            {draft?.dish && (
              <p>
                Requested · {draft.quantity} × {draft.dish}
                {draft.restaurant && " · " + draft.restaurant}
              </p>
            )}
            {draft?.destination && <p>Requested delivery · {draft.destination}</p>}
            {draft?.stage === "address" &&
              (draft.suggestedCentre ? (
                <p>Say “continue” for {draft.suggestedCentre} city centre.</p>
              ) : (
                <a href="/profile">Update delivery in Profile</a>
              ))}
            {draft?.stage === "choose" && <p>Choose in chat · {draft.options.join(" / ")}</p>}
            {draft?.stage === "limit" && <p>Waiting for a limit change</p>}
            {rules.spend && (
              <p>Budget · {price && cap(price) === rules.spend ? display(price) : "up to ₹" + rules.spend}</p>
            )}
            {rules.minutes && <p>Within {rules.minutes} minutes</p>}
            {!!rules.diets.length && <p>{rules.diets.join(", ")}</p>}
            {!!rules.allergens.length && <p>Avoid · {rules.allergens.join(", ")}</p>}
            {!!items.length && (
              <div>
                <span>
                  {items.reduce((n, i) => n + i.quantity, 0)} in cart · {Math.ceil(view.eta)} min
                </span>
                <strong>₹{view.total}</strong>
              </div>
            )}
            <small>
              {preview
                ? "Review checkout before confirming."
                : "Only items in your cart count toward the total."}
            </small>
          </aside>
          <h2 id="cart">Your cart</h2>
          {!items.length ? <p>Your cart is empty.</p> : <strong>{items[0].restaurant}</strong>}
          {items.map((d) => (
            <form
              className="dish"
              key={d.id + "-" + version}
              onSubmit={async (e) => {
                e.preventDefault();
                const form = e.currentTarget;
                const field = form.elements.namedItem("quantity") as HTMLInputElement;
                const submitted = field.value;
                const result = await edit(d.id, Number(submitted));
                if (result === "reset" && form.isConnected && field.value === submitted) form.reset();
              }}
            >
              {d.name} · {d.id} · ₹{d.price} × {d.quantity}
              <label>
                Quantity
                <input type="number" min="0" required name="quantity" defaultValue={d.quantity} />
              </label>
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
          {items.length > 0 && <p>Delivery in about {Math.ceil(view.eta)} min</p>}
          <details>
            <summary>
              Order limits{" "}
              {rules.spend &&
                "· " + (price && cap(price) === rules.spend ? display(price) : "₹" + rules.spend)}{" "}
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
          {preview && (
            <form
              className="review"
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
              {preview.summary.items.map((d) => (
                <p key={d.id}>
                  {d.quantity} × {d.name} ({d.id}) · ₹{d.quantity * d.price}
                </p>
              ))}
              <strong>
                ₹{preview.summary.total} · {Math.ceil(preview.summary.eta)} min
              </strong>
              <p>{preview.summary.address}</p>
              <small>Confirm by {new Date(preview.expires).toISOString().slice(11, 19)} UTC</small>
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
          {orders.length > 0 && <h3>Recent orders</h3>}
          {orders.map((o) => (
            <div key={o.id} className="dish">
              <strong>{o.status}</strong>
              <p>Order ID {o.id}</p>
              {o.items.map((d) => (
                <div key={d.id}>
                  {d.quantity} × {d.name}
                </div>
              ))}
              <div className="actions">
                <button onClick={() => run({ action: "track", order: o.id })}>Track</button>
                {["PLACED", "ACCEPTED"].includes(o.status) && (
                  <button onClick={() => run({ action: "cancel", order: o.id })}>Cancel order</button>
                )}
              </div>
            </div>
          ))}
        </section>
      </fieldset>
    </>
  );
}
