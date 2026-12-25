import { redirect } from "next/navigation";
import { currentUser } from "../../lib/session";
import { database } from "../../lib/db";
import type { Profile } from "../../lib/profile";
import Editor from "./editor";

export default async function ProfilePage({ searchParams }: PageProps<"/profile">) {
  const owner = await currentUser();
  if (!owner) redirect("/login");
  const [profile] = await database()<Profile[]>`SELECT city,address,lat,lng,diet,budget,allergens,unsupported
    FROM profiles WHERE owner = ${owner}`;
  const review = profile && (await searchParams).review === "limits";
  if (review) {
    const [cart] = await database()`SELECT rules FROM carts WHERE owner=${owner}`;
    if (cart) {
      profile.allergens = [...new Set<string>([...profile.allergens, ...cart.rules.allergens])];
      const strictest = (["jain", "veg", "eggetarian", "nonveg"] as const).find(
        (d) => d === profile.diet || cart.rules.diets.includes(d),
      );
      if (strictest) profile.diet = strictest;
    }
  }
  return (
    <div className="account">
      <h1>Your profile</h1>
      {review && (
        <p>Review the restrictions from your cart. Select Save profile to apply them to your account.</p>
      )}
      <Editor profile={profile} />
    </div>
  );
}
