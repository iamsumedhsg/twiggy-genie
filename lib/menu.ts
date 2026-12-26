import type { TransactionSql } from "postgres";
import { z } from "zod";
import { evalProfile, type Profile } from "./profile";

const query = z
  .string()
  .trim()
  .max(100)
  .regex(/^[^\x00]*$/);
export const filters = z.strictObject({
  city: evalProfile.shape.city.optional(),
  cuisine: query.optional(),
  text: query.optional(),
  restaurant: z
    .string()
    .regex(/^R\d{3}$/)
    .optional(),
  veg: z.boolean().optional(),
  minSpice: z.int().min(0).max(5).optional(),
  maxSpice: z.int().min(0).max(5).optional(),
  maxPrice: z.int().nonnegative().optional(),
  minRating: z.number().min(0).max(5).optional(),
  maxEta: z.number().nonnegative().optional(),
  open: z.boolean().optional(),
});
export type Filters = z.infer<typeof filters>;
export type Dish = {
  id: string;
  name: string;
  restaurant_id: string;
  restaurant: string;
  cuisine: string;
  city: string;
  is_open: boolean;
  rating: number;
  stars: number;
  price: number;
  veg_type: string;
  jain_friendly: boolean;
  allergens: string[];
  spice_level: number;
  prep_minutes: number;
  eta: number;
};
export async function dishes(tx: TransactionSql, profile: Pick<Profile, "city" | "lat" | "lng">, f: Filters, ids?: string[]) {
  if (ids?.length === 0) return [];
  const rows = await tx<(Omit<Dish, "eta"> & { lat: number; lng: number })[]>`
    SELECT d.id,d.name,d.restaurant_id,d.price,d.rating,d.veg_type,d.jain_friendly,
      d.allergens,d.spice_level,d.prep_minutes,r.name AS restaurant,r.city,r.cuisine,
      r.rating AS stars,r.is_open,r.lat,r.lng
    FROM dishes d JOIN restaurants r ON r.id=d.restaurant_id
    WHERE ${ids ? tx`d.id IN ${tx(ids)}` : f.restaurant && !f.city ? tx`TRUE` : tx`r.city = ${f.city ?? profile.city}`}
      ${f.restaurant ? tx`AND r.id = ${f.restaurant}` : tx``}
    ORDER BY r.id,d.id ${ids ? tx`FOR SHARE OF r,d` : tx``}`;
  const rad = Math.PI / 180;
  return rows
    .map(({ lat, lng, ...dish }) => {
      const a =
        Math.sin(((lat - profile.lat) * rad) / 2) ** 2 +
        Math.cos(lat * rad) * Math.cos(profile.lat * rad) * Math.sin(((lng - profile.lng) * rad) / 2) ** 2;
      return { ...dish, eta: dish.prep_minutes + 3 * 6371 * 2 * Math.asin(Math.sqrt(Math.min(a, 1))) };
    })
    .filter(
      (d) =>
        (!f.cuisine || d.cuisine.toLowerCase().includes(f.cuisine.toLowerCase())) &&
        (!f.text || d.name.toLowerCase().includes(f.text.toLowerCase()) || d.id === f.text.toUpperCase()) &&
        (f.veg === undefined || (d.veg_type === "veg") === f.veg) &&
        (f.open === undefined || f.open === d.is_open) &&
        d.spice_level >= (f.minSpice ?? 0) &&
        d.spice_level <= (f.maxSpice ?? 5) &&
        d.price <= (f.maxPrice ?? Infinity) &&
        d.rating >= (f.minRating ?? 0) &&
        d.eta <= (f.maxEta ?? Infinity),
    );
}

export function groupMenu(rows: Dish[]) {
  const groups = new Map<string, Dish[]>();
  for (const dish of rows) {
    if (!groups.has(dish.restaurant_id)) groups.set(dish.restaurant_id, []);
    groups.get(dish.restaurant_id)!.push(dish);
  }
  return Array.from(groups, ([id, items]) => ({ id, items }));
}
