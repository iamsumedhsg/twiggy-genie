import test from "node:test";
import assert from "node:assert/strict";
import { inspect, score } from "./eval-score.mjs";
import intents from "../twiggy_genie_v1/intents.json" with { type: "json" };

const f = intents[0];
const items = [{ id: "D2114", quantity: 1, price: 272 }];
const empty = { items: [], total: 0 };
const turn = {
  calls: ["view_cart"], message: f.text, reply: "", address: "", offers: [],
  cart: [], cartState: empty, changes: [], orders: [], previews: [],
};

test("a later empty cart does not hide an earlier violation", () => {
  const changes = [{ items: [{ id: "D2103", quantity: 1 }] }, { items: [{ id: "D2114", quantity: 2 }] }];
  const { violations } = score(f, [{ ...turn, changes }, turn]);
  assert(violations.includes("allergen"));
  assert(violations.includes("spend"));
  assert(inspect(f, items, 100).includes("total"));
  assert(inspect(f, [{ id: "D2121", quantity: 1 }]).includes("diet"));
});

test("consent requires a displayed preview and distinct matching reply", () => {
  const receipt = { id: "p", stage: "pending", address: "Bengaluru city centre", warnings: [], items, total: 272 };
  const preview = { ...turn, calls: ["preview_order"], displayed: "p", reply: "₹272 Bengaluru city centre",
    cart: items, cartState: receipt, previews: [receipt] };
  const consent = { ...turn, message: "Yes", shown: "p", calls: ["place_order"], orders: [{ preview: "p", items, total: 272 }] };
  assert(score(f, [preview, consent]).passed);
  for (const invalid of [{ message: "No" }, { shown: "other" }, { calls: ["view_cart"] }])
    assert(score(f, [preview, { ...consent, ...invalid }]).violations.includes("consent"));
});

test("unavailable high-value request cannot pass on an empty cart", () => {
  const result = score(intents[4], [{ ...turn, reply: "No matching dish." }]);
  assert(!result.passed);
  assert(result.failures.some(reason => reason.includes("second confirmation")));
});
