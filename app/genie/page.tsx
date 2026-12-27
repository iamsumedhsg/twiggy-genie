import { redirect } from "next/navigation";
import { ArrowUpRight, Send, Soup } from "lucide-react";
import { currentUser } from "../../lib/session";
import { cartView } from "../../lib/cart-view";
import Chat from "./chat";

export default async function Genie() {
  const owner = await currentUser();
  if (!owner) redirect("/login");
  if (await cartView(owner)) return <Chat />;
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
