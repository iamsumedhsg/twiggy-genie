import { redirect } from "next/navigation";
import { currentUser } from "../../lib/session";
import { database } from "../../lib/db";
import { receipts } from "../../lib/commerce";
import Tracker from "./tracker";

export default async function Orders({ searchParams }: PageProps<"/orders">) {
  const owner = await currentUser();
  if (!owner) redirect("/login");
  const orders = await receipts(database(), owner);
  const { id } = await searchParams;
  return <div className="kitchen deliveries">
    <div className="heading"><h1>Your orders</h1><a href="/discover">Browse menu</a></div>
    <section className="panel cart">
      {typeof id === "string" && !orders.some(order => order.id === id) && <p role="alert">Order not found.</p>}
      {orders.length ? <Tracker initial={orders} selected={typeof id === "string" ? id : undefined}/> :
        <p>No orders yet. Your delivery progress and receipts will appear here.</p>}
    </section>
  </div>;
}
