import "server-only";
import { cache } from "react";
import { commerce } from "./commerce";
import { database } from "./db";

// Reuse the authenticated snapshot within one server render.
export const cartView = cache(async (owner: string) => {
  const sql = database();
  const [profile] = await sql`SELECT owner FROM profiles WHERE owner=${owner}`;
  if (!profile) return;
  const result = await commerce(sql, owner, {action:"view"});
  if (!result.cart) throw new Error("Missing cart");
  return result;
});
