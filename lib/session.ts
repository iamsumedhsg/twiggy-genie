import "server-only";
import { cookies } from "next/headers";
import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { digest } from "./bearer";
import { database } from "./db";

export const secret = () => randomBytes(32).toString("base64url");
export { digest };

export async function passwordHash(password: string, salt = secret()) {
  const key = await new Promise<Buffer>((resolve, reject) =>
    scrypt(password, salt, 64, { N: 131072, maxmem: 192 * 1024 ** 2 },
      (err, value) => err ? reject(err) : resolve(value)));
  return salt + "." + key.toString("hex");
}

export async function authenticate(email: string, password: string) {
  const [user] = await database()`SELECT id, verifier FROM users WHERE email = ${email}`;
  const check = await passwordHash(password, user?.verifier.split(".")[0]);
  if (user && timingSafeEqual(Buffer.from(check), Buffer.from(user.verifier))) return user.id as string;
}

export async function currentSession() {
  const value = (await cookies()).get("twiggy")?.value;
  if (!value) return;
  const login = digest(value);
  const [row] = await database()`SELECT owner FROM sessions WHERE digest = ${login} AND expires > now()`;
  if (row) return { owner: row.owner as string, login };
}

export async function currentUser(): Promise<string | undefined> {
  return (await currentSession())?.owner;
}

export function json(data: object, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
}
