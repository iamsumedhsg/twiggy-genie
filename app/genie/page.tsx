import { redirect } from "next/navigation";
import { currentUser } from "../../lib/session";
import { database } from "../../lib/db";
import { Fixture } from "../fixture";

export default async function Genie() {
  const owner = await currentUser();
  if (!owner) redirect("/login");
  if (!(await database()`SELECT 1 FROM profiles WHERE owner = ${owner}`).length) redirect("/profile");
  return <><h1>Genie kitchen</h1>
    <div className="workspace"><section className="panel" aria-labelledby="chat">
      <h2 id="chat">Chat with Genie</h2>
      <div className="history" role="log" aria-label="Chat history"><p>Your conversation will appear here.</p></div>
      <details><summary>Tool activity</summary><p>No tools have run.</p></details>
      <fieldset disabled><label>Message<textarea rows={2} placeholder="What sounds good today?" /></label>
        <button type="button">Send message</button></fieldset>
    </section><section className="panel cart" aria-labelledby="cart"><h2 id="cart">Your cart</h2>
      <p>Your cart is empty.</p><div className="total"><strong>Total</strong><span>₹0</span></div>
      <button type="button" disabled>Place order</button>
    </section></div>
    <Fixture empty="Chat and ordering are in development." loading="Loading your conversation…" error="Your conversation could not be loaded." />
  </>;
}
