import { redirect } from "next/navigation";
import { ArrowUpRight, Send, Soup } from "lucide-react";
import { currentUser } from "../../lib/session";
import { database } from "../../lib/db";
import { commerce } from "../../lib/commerce";
import Kitchen from "./kitchen";

export default async function Genie() {
  const owner = await currentUser();
  if (!owner) redirect("/login");
  const [profile] = await database()`SELECT city FROM profiles WHERE owner = ${owner}`;
  if (!profile) redirect("/profile");
  const initial = await commerce(database(), owner, { action: "view" });
  if (!initial.cart) throw new Error("Missing cart");
  const { menu } = await commerce(database(), owner, { action: "search", filters: { city: profile.city } });
  return <>
    <section id="chat" aria-labelledby="welcome">
      <div className="composer">
        <h1 id="welcome"><Soup aria-hidden size={36}/>Start a chat with Pantry</h1>
        <fieldset disabled>
          <textarea aria-label="Message" rows={2} placeholder="What are you craving today?" />
          <div className="actions">
            <small>Chat is coming soon</small>
            <button><Send size={16} aria-hidden/>Send message</button>
          </div>
        </fieldset>
        <a href="#discover">Browse restaurants <ArrowUpRight size={16} aria-hidden/></a>
      </div>
    </section>
    <Kitchen initial={initial} city={profile.city} initialMenu={menu}/>
  </>;
}
