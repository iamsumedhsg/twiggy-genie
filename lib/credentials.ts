import "server-only";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { database } from "./db";
import { digest, secret } from "./session";

function key() {
  const hex = process.env.TOKEN_KEY ?? "";
  if (!/^[a-f0-9]{64}$/i.test(hex)) throw new Error("Missing token key");
  return Buffer.from(hex, "hex");
}

export async function personalToken(owner: string) {
  const token = secret(), iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  cipher.setAAD(Buffer.from(owner));
  const encrypted = Buffer.concat([cipher.update(token), cipher.final()]);
  const sealed = Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString("base64");
  const [row] = await database()`INSERT INTO credentials (owner, digest, sealed)
    VALUES (${owner}, ${digest(token)}, ${sealed})
    ON CONFLICT (owner) DO UPDATE SET owner = excluded.owner RETURNING sealed`;
  const bytes = Buffer.from(row.sealed, "base64");
  const reader = createDecipheriv("aes-256-gcm", key(), bytes.subarray(0, 12));
  reader.setAAD(Buffer.from(owner));
  reader.setAuthTag(bytes.subarray(12, 28));
  return Buffer.concat([reader.update(bytes.subarray(28)), reader.final()]).toString();
}
