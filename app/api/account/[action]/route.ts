import { commerce, Refusal, lifecycle } from "../../../../lib/commerce";
import { personalToken } from "../../../../lib/credentials";
import { browserProfile, normalize } from "../../../../lib/profile";
import { cookies } from "next/headers";
import { z } from "zod";
import { database } from "../../../../lib/db";
import { authenticate, currentUser, digest, json, passwordHash, secret } from "../../../../lib/session";

const login = z.strictObject({
  email: z.string().trim().toLowerCase().max(254).pipe(z.email()),
  password: z.string().min(8).max(256),
});

export async function POST(request: Request, context: RouteContext<"/api/account/[action]">) {
  const host = request.headers.get("host");
  const local = /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host ?? "");
  const protocol = local ? new URL(request.url).protocol : "https:";
  if (!host || request.headers.get("origin") !== protocol + "//" + host)
    return json({ error: "Invalid request origin." }, 403);
  try {
    const { action } = await context.params;
    const sql = database();
    const jar = await cookies();
    if (action === "logout") {
      await sql`DELETE FROM sessions WHERE digest = ${digest(jar.get("twiggy")?.value ?? "")}`;
      jar.delete("twiggy");
      return json({ to: "/login" });
    }
    const body = await request.json().catch(() => null);
    if (action === "login" || action === "signup") {
      const parsed = login.safeParse(body);
      if (!parsed.success) return json({ error: "Enter a valid email and an 8–256 character password." }, 400);
      const { email, password } = parsed.data;
      let owner: string | undefined;
      if (action === "signup") {
        const verifier = await passwordHash(password);
        const [created] = await sql`INSERT INTO users (email, verifier) VALUES (${email}, ${verifier})
          ON CONFLICT DO NOTHING RETURNING id`;
        if (!created) return json({ error: "Email already registered. Try logging in." }, 409);
        owner = created.id;
      } else owner = await authenticate(email, password);
      if (!owner) return json({ error: "Check your email and password." }, 401);
      const session = secret();
      await sql`INSERT INTO sessions VALUES (${digest(session)}, ${owner}, now() + interval '7 days')`;
      jar.set("twiggy", session, { httpOnly: true, sameSite: "lax", secure: protocol === "https:", path: "/", maxAge: 604800 });
      const [profile] = await sql`SELECT 1 FROM profiles WHERE owner = ${owner}`;
      return json({ to: profile ? "/genie" : "/profile" });
    }
    const owner = await currentUser();
    if (!owner) return json({ to: "/login" }, 401);
    if (action === "delivery") {
      const ids = z.array(z.uuid()).min(1).safeParse(body);
      if (!ids.success) return json({ error: "Invalid order IDs." }, 400);
      const rows = await sql<{ id: string; placed: Date; cancelled: boolean }[]>
        `SELECT id,placed,cancelled FROM orders WHERE owner=${owner} AND id IN ${sql(ids.data)}`;
      const now = Date.now();
      return json(rows.map(row => ({ id: row.id, status: lifecycle(now - row.placed.getTime(), row.cancelled) })));
    }
    if (action === "commerce") {
      try {
        return json(await commerce(sql, owner, body));
      } catch (error) {
        if (error instanceof Refusal) return json({ reason:error.reason, error:error.message },400);
        throw error;
      }
    }
    if (action === "profile" || action === "checkout-profile") {
      const parsed = browserProfile.safeParse(body);
      if (!parsed.success) return json({ error: "Check your address, coordinates, allergens and whole-rupee budget." }, 400);
      const profile = normalize(parsed.data);
      await sql`INSERT INTO profiles ${sql({ owner, ...profile })}
        ON CONFLICT (owner) DO UPDATE SET ${sql(profile)}`;
      return json({ to: action === "checkout-profile" ? "/discover#cart" : "/genie" });
    }
    if (action === "reveal") return json({ token: await personalToken(owner) });
    if (action === "revoke") {
      await sql`DELETE FROM credentials WHERE owner = ${owner}`;
      return json({ message: "Token revoked." });
    }
    return json({ error: "Unknown action." }, 404);
  } catch {
    return json({ error: "Account service unavailable. Please retry." }, 503);
  }
}
