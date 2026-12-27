"use client";

import { ChevronLeft, ChevronRight, SlidersHorizontal, MapPin, Plus } from "lucide-react";
import { useState } from "react";
import type { Result } from "../../lib/commerce";
import type { Filters } from "../../lib/menu";
import { centres } from "../../lib/profile";
import { Logout, useRequest } from "../request";
import { useCart } from "../cart";

export default function Kitchen({ city, initialMenu }: { initialMenu: Result["menu"]; city: string }) {
  const [menu, setMenu] = useState(initialMenu);
  const [search, setSearch] = useState(0);
  const { send, pending, message } = useRequest();
  const { add, busy } = useCart();
  async function searchMenu(filters: Filters) {
    const result: Result | undefined = await send("commerce", {action:"search", filters});
    if (result?.menu) {
      setSearch(n => n + 1);
      setMenu(result.menu);
    }
  }
  return (
    <>
      {message && !pending && <p role="alert">{message}</p>}
      <fieldset disabled={pending || busy} className="kitchen">
        <section id="discover">
          <div className="heading">
            <h1>Discover</h1>
            <span><MapPin size={16} aria-hidden/>Delivery to {city}</span>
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
              void searchMenu(filters);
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
