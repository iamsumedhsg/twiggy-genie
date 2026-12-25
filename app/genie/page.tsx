import { redirect } from "next/navigation";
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
  return (
    <>
      <h1>Genie kitchen</h1>
      <Kitchen initial={initial} city={profile.city} />
    </>
  );
}
