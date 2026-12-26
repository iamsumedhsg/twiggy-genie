import { redirect } from "next/navigation";
import { currentUser } from "../../lib/session";
import { database } from "../../lib/db";
import { commerce } from "../../lib/commerce";
import { dishes, groupMenu } from "../../lib/menu";
import { centres, evalProfile } from "../../lib/profile";
import Kitchen, { Restaurant } from "../genie/kitchen";

export default async function Discover({ searchParams }: PageProps<"/discover">) {
  const owner = await currentUser();
  if (!owner) redirect("/login");
  const [profile] = await database()`SELECT city FROM profiles WHERE owner = ${owner}`;
  if (!profile) {
    // Read-only browsing uses the selected city centre without creating a profile or cart.
    const parsed = evalProfile.shape.city.safeParse((await searchParams).city);
    const city = parsed.success ? parsed.data : "Bengaluru";
    const [lat, lng] = centres[city];
    const rows = await database().begin(tx => dishes(tx, { city, lat, lng }, {}));
    return <div className="kitchen">
      <section id="discover">
        <div className="heading"><h1>Discover</h1><a href="/profile">Set up profile</a></div>
        <form className="actions">
          <select aria-label="City" name="city" defaultValue={city}>
            {Object.keys(centres).map(name => <option key={name}>{name}</option>)}
          </select>
          <button>Browse city</button>
        </form>
        <small>Times are estimates for {city} city centre. Save your profile to add dishes and check dietary restrictions.</small>
        <div key={city} className="results" aria-label="Restaurants" role="region" tabIndex={0}>
          {groupMenu(rows).map(group => <Restaurant key={group.id} group={group} />)}
        </div>
      </section>
    </div>;
  }
  const initial = await commerce(database(), owner, { action: "view" });
  if (!initial.cart) throw new Error("Missing cart");
  const { menu } = await commerce(database(), owner, { action: "search", filters: { city: profile.city } });
  return <Kitchen initial={initial} city={profile.city} initialMenu={menu}/>;
}
