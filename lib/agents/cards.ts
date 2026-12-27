import type { Dish } from "../menu";
import type { View } from "../commerce";

type Basket = Pick<View, "items" | "total" | "eta">;

export function basketCard({ items, total, eta }: Basket) {
  return {
    total, eta,
    items: items.map(({ id, name, quantity, price }) => ({ id, name, quantity, price })),
  };
}

export function menuCard(dishes: Dish[], note: string, canAdd = false) {
  return {
    kind: "menu" as const, note, canAdd,
    dishes: dishes.map(({ id, name, restaurant, price, rating, eta, spice_level, veg_type, allergens }) =>
      ({ id, name, restaurant, price, rating, eta, spice_level, veg_type, allergens })),
  };
}

export type ChatCard =
  | ReturnType<typeof menuCard>
  | { kind: "cart"; title: string; note: string; basket: ReturnType<typeof basketCard>; proposal?: "Replace cart" | "Fill cart" }
  | { kind: "preview"; address: string; warnings: string[]; note: string; basket: ReturnType<typeof basketCard> }
  | { kind: "order"; id: string; status: string; note: string };
