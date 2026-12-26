import { redirect } from "next/navigation";
import { ArrowUpRight, Send, Soup } from "lucide-react";
import { currentUser } from "../../lib/session";
import { database } from "../../lib/db";
import { commerce } from "../../lib/commerce";
import Chat from "./chat";

export default async function Genie() {
  const owner = await currentUser();
  if (!owner) redirect("/login");
  const [profile] = await database()`SELECT owner FROM profiles WHERE owner=${owner}`;
  if (profile) {
    const initial = await commerce(database(), owner, { action: "view" });
    if (initial.cart) return <Chat initial={initial} />;
  }
  return (
    <section id="chat" aria-labelledby="welcome">
      <div className="composer">
        <h1 id="welcome"><Soup aria-hidden size={36}/>Start a chat with Genie</h1>
        <fieldset disabled>
          <textarea aria-label="Message" rows={2} placeholder="What are you craving today?" />
          <div className="actions">
            <small>Save your profile to chat</small>
            <button><Send size={16} aria-hidden/>Send message</button>
          </div>
        </fieldset>
        <a href="/profile">Set up profile <ArrowUpRight size={16} aria-hidden/></a>
        <a href="/discover">Browse restaurants <ArrowUpRight size={16} aria-hidden/></a>
      </div>
    </section>
  );
}
