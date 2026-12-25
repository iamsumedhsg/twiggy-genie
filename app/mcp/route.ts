import { createMcpHandler } from "@modelcontextprotocol/server";
import { orderingServer } from "../../lib/mcp";
import { bearerOwner } from "../../lib/bearer";
import { database } from "../../lib/db";

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin)
    return Response.json({ reason: "origin", message: "Use the Twiggy origin." }, { status: 403 });
  const token = /^Bearer ([^\s]+)$/i.exec(request.headers.get("authorization") ?? "")?.[1];
  const sql = database();
  const owner = token && (await bearerOwner(sql, token));
  if (!owner)
    return Response.json(
      { reason: "unauthorized", message: "Provide a valid Twiggy bearer token." },
      { status: 401, headers: { "WWW-Authenticate": "Bearer", "Cache-Control": "no-store" } },
    );
  const response = await createMcpHandler(() => orderingServer(sql, owner)).fetch(request);
  response.headers.set("Cache-Control", "no-store");
  return response;
}
