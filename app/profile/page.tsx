import { redirect } from "next/navigation";
import { currentUser } from "../../lib/session";
import { database } from "../../lib/db";
import type { Profile } from "../../lib/profile";
import Editor from "./editor";

export default async function ProfilePage() {
  const owner = await currentUser();
  if (!owner) redirect("/login");
  const [profile] = await database()<Profile[]>`SELECT city,address,lat,lng,diet,budget,allergens,unsupported
    FROM profiles WHERE owner = ${owner}`;
  return <div className="account"><h1>Your profile</h1><Editor profile={profile} /></div>;
}
