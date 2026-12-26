import { ArrowUpRight, CodeXml, ReceiptText, ShoppingBag, Soup } from "lucide-react";
import { redirect } from "next/navigation";
import { currentUser } from "../../lib/session";
import { database } from "../../lib/db";
import type { Profile } from "../../lib/profile";
import { commerce } from "../../lib/commerce";
import { Logout } from "../request";
import Editor, { TokenPanel } from "./editor";

export default async function ProfilePage({ searchParams }: PageProps<"/profile">) {
  const owner = await currentUser();
  if (!owner) redirect("/login");
  const [profile] = await database()<Profile[]>`SELECT city,address,lat,lng,diet,budget,allergens,unsupported
    FROM profiles WHERE owner = ${owner}`;
  const [user] = await database()`SELECT email FROM users WHERE id = ${owner}`;
  const view = profile && await commerce(database(), owner, { action: "view" });
  const rules = (await searchParams).review === "limits" ? view?.cart?.rules : undefined;
  const review = rules && profile ? {
    ...profile,
    allergens: [...new Set([...profile.allergens, ...rules.allergens])],
    diet: (["jain", "veg", "eggetarian", "nonveg"] as const)
      .find(d => d === profile.diet || rules.diets.includes(d)) ?? profile.diet,
  } : undefined;
  return <div className="settings">
    <div className="heading">
      <span className="wordmark"><Soup aria-hidden/>Twiggy</span>
      <h1>Settings &amp; developer options</h1>
      <Logout />
    </div>
    {!profile && <p>Browse restaurants now or save your diet and budget below to start ordering.</p>}
    <div className="columns">
      <Editor profile={profile} review={review} email={user.email ?? "Twiggy"} />
      <div className="side">
        {profile ? <TokenPanel /> : <section className="panel">
          <h2><CodeXml aria-hidden/>Developer options</h2>
          <p>Save your profile to connect an MCP client to Twiggy.</p>
        </section>}
        <section className="panel orders">
          <h2><ReceiptText aria-hidden/>Recent orders</h2>
          {!view?.orders?.length ? <div className="empty-orders">
            <ShoppingBag size={36} aria-hidden/>
            <strong>No orders yet</strong>
            <a href="/discover">Browse restaurants <ArrowUpRight size={16} aria-hidden/></a>
          </div> : <>
            <a href="/discover#orders">Track or cancel orders</a>
            {view.orders.map(order => <article className="dish" key={order.id}>
              <div className="order-line">
                <strong>{order.items[0]?.restaurant}</strong>
                <b>₹{order.items.reduce((sum, item) => sum + item.price * item.quantity, 0)}</b>
              </div>
              <small className={order.status === "CANCELLED" ? "" : "open"}>{order.status}</small>
              {order.items.map(item => <div key={item.id}>{item.quantity} × {item.name}</div>)}
              <small>Order ID {order.id}</small>
            </article>)}
          </>}
        </section>
      </div>
    </div>
  </div>;
}
