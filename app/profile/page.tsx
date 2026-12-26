import { redirect } from "next/navigation";
import { currentUser } from "../../lib/session";
import { database } from "../../lib/db";
import type { Profile } from "../../lib/profile";
import { commerce } from "../../lib/commerce";
import { Logout } from "../request";
import Editor, { TokenPanel } from "./editor";

export default async function ProfilePage() {
  const owner = await currentUser();
  if (!owner) redirect("/login");
  const [profile] = await database()<Profile[]>`SELECT city,address,lat,lng,diet,budget,allergens,unsupported
    FROM profiles WHERE owner = ${owner}`;
  const [user] = await database()`SELECT email FROM users WHERE id = ${owner}`;
  const view = profile && await commerce(database(), owner, { action: "view" });
  return <div className="settings">
    <div className="heading"><h1>Settings</h1><Logout /></div>
    {!profile && <p>Browse restaurants now or save your diet and budget below to start ordering.</p>}
    <div className="columns">
      <Editor profile={profile} email={user.email ?? "Twiggy Genie"} />
      <div className="side">
        {profile ? <TokenPanel /> : <section className="panel">
          <h2>Developer options</h2><p>Save your profile to create a personal MCP token.</p>
        </section>}
        <section className="panel orders">
          <h2>Recent orders</h2>
          {!view?.orders?.length ? <p>No orders yet.</p> : <>
            <a href="/discover#orders">Track or cancel orders</a>
            {view.orders.map(order => <article className="dish" key={order.id}>
              <small className="open">{order.status}</small>
              {order.items.map(item => <div key={item.id}>{item.quantity} × {item.name}</div>)}
              <small>Order ID {order.id}</small>
            </article>)}
          </>}
        </section>
      </div>
    </div>
  </div>;
}
