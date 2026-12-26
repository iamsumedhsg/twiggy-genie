import { redirect } from "next/navigation";
import { ArrowUpRight, Send, Soup } from "lucide-react";
import { currentUser } from "../../lib/session";


export default async function Genie() {
  const owner = await currentUser();
  if (!owner) redirect("/login");
  return (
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
        <a href="/discover">Browse restaurants <ArrowUpRight size={16} aria-hidden/></a>
      </div>
    </section>
  );
}
