"use client";
import { CodeXml, Leaf, MapPin, Pencil, ShieldAlert, Wallet } from "lucide-react";
import { useEffect, useState } from "react";
import { centres, diets, restrictions, type Profile } from "../../lib/profile";
import { useRequest } from "../request";

const dietNames = { veg: "Vegetarian", nonveg: "Non-vegetarian", jain: "Jain", eggetarian: "Eggetarian" };

export default function Editor({ profile, email, review, checkout }: { checkout?: boolean; profile?: Profile; email: string; review?: Profile }) {
  const [editing, setEditing] = useState(!profile || !!review || !!checkout);
  const [suggested, setSuggested] = useState(review);
  return <section className="panel preferences">
    <div className="identity">
      <span aria-hidden>{email.slice(0, 1).toUpperCase()}</span>
      <div><h2>Your profile</h2>{email}</div>
    </div>
    {suggested && <p>Review the restrictions from your cart. Save your profile to keep them on your account.</p>}
    {profile && !editing ? <div className="profile-summary">
      <dl>
        <div><dt><Leaf/>Diet</dt><dd>{dietNames[profile.diet]}</dd></div>
        <div><dt><Wallet/>Default budget</dt><dd>₹{profile.budget}</dd></div>
        <div><dt><MapPin/>Delivery address</dt>
          <dd>{profile.address ? profile.address + ", " + profile.city : profile.city + " city centre"}</dd>
        </div>
        <div><dt><ShieldAlert/>Allergens</dt>
          <dd>{profile.allergens.map(name => <span key={name}>{name.replaceAll("_", " ")}</span>)}
            {!profile.allergens.length && !profile.unsupported.length && "None listed"}
            {!!profile.unsupported.length && <p role="alert">Twiggy cannot check for {profile.unsupported.join(", ")}.</p>}
          </dd>
        </div>
      </dl>
      <button onClick={() => setEditing(true)}><Pencil size={16} aria-hidden/>Edit profile</button>
    </div> : <ProfileForm checkout={checkout} profile={suggested ?? profile} cancel={() => { if (checkout) return window.location.assign("/discover#cart"); setSuggested(undefined); setEditing(false); }} />}
  </section>;
}

function ProfileForm({ profile, cancel, checkout }: { checkout?: boolean; profile?: Profile; cancel: () => void }) {
  const { send, pending, message } = useRequest();
  const [city, setCity] = useState(profile?.city ?? "Bengaluru");
  const [address, setAddress] = useState(profile?.address ?? "");
  const [confirmed, confirm] = useState(Boolean(profile?.address));
  const [names, setNames] = useState(profile ? [...profile.allergens, ...profile.unsupported].join(", ") : "");
  const allergens = names.split(",").map(item => item.trim()).filter(Boolean);
  const tracked = restrictions(allergens);
  return <form method="post" onSubmit={event => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    send(checkout ? "checkout-profile" : "profile", { city, diet: data.get("diet"), budget: Number(data.get("budget")), allergens,
      location: address.trim() ? { address, confirmed, lat: Number(data.get("lat")), lng: Number(data.get("lng")) } : null });
  }}>
    <fieldset disabled={pending}>
      <h3><MapPin aria-hidden/>Delivery details</h3>
      <label>City<select value={city} onChange={event => {
        setCity(event.target.value as Profile["city"]); confirm(false);
      }}>{Object.keys(centres).map(name => <option key={name}>{name}</option>)}</select></label>
      <label>Delivery address (optional)<textarea rows={2} maxLength={500} value={address}
        onChange={event => { setAddress(event.target.value); confirm(false); }} /></label>
      {address.trim() ? <div onInput={event => {
        if ((event.target as HTMLInputElement).type === "number") confirm(false);
      }}>
        <label>Latitude<input required type="number" name="lat" min={-90} max={90} step="any" defaultValue={profile?.address ? profile.lat : ""} /></label>
        <label>Longitude<input required type="number" name="lng" min={-180} max={180} step="any" defaultValue={profile?.address ? profile.lng : ""} /></label>
        <label><input type="checkbox" required checked={confirmed} onChange={event => confirm(event.target.checked)} /> I confirm these coordinates match my address.</label>
      </div> : <p>Using {city} city centre ({centres[city].join(", ")}).</p>}
      <h3><Leaf aria-hidden/>Food preferences</h3>
      <div className="preference-pair">
      <label>Diet<select name="diet" required defaultValue={profile?.diet ?? ""}>
        <option disabled value="">Choose a diet</option>
        {diets.map(diet => <option key={diet} value={diet}>{dietNames[diet]}</option>)}</select></label>
      <label>Default budget (₹)<input name="budget" type="number" min="1" required defaultValue={profile?.budget} /></label>
      </div>
      <label>Allergens (comma-separated)<input value={names} onChange={event => setNames(event.target.value)} placeholder="Nuts, milk, prawns" /></label>
      {tracked.allergens.length > 0 && <p>Tracked allergens include {tracked.allergens.join(", ")}.</p>}
      {tracked.unsupported.length > 0 && <p role="alert">Twiggy cannot check for {tracked.unsupported.join(", ")}.</p>}
      <div className="actions">
        <button>Save profile</button>
        {profile && <button type="button" onClick={cancel}>Cancel</button>}
      </div>
      <p role="status">{message}</p>
    </fieldset>
  </form>;
}

export function TokenPanel() {
  const [endpoint, setEndpoint] = useState("/mcp");
  useEffect(() => setEndpoint(location.origin + "/mcp"), []);
  const [token, setToken] = useState("");
  const { send, pending, message, setMessage } = useRequest();
  return <section className="panel developer"><h2><CodeXml aria-hidden/>Developer options</h2>
    <p>Connect a trusted MCP client using Streamable HTTP and a bearer token. <a href="/docs/mcp">MCP guide</a></p>
    <label>Server URL<input readOnly value={endpoint} onFocus={e => e.target.select()} /></label>
    <p>Keep your token private. It lets clients edit your cart and place orders. Reveal creates a token if needed.</p>
    {token && <p><code>{token}</code></p>}
    <fieldset disabled={pending} className="actions">
      <button onClick={async () => setToken(token ? "" : (await send("reveal"))?.token ?? "")}>
        {token ? "Hide" : "Reveal token"}</button>
      {token && <button onClick={async () => {
        try { await navigator.clipboard.writeText(token); setMessage("Copied."); }
        catch { setMessage("Select the token and copy manually."); }
      }}>Copy</button>}
      <button onClick={() => { setToken(""); send("revoke"); }}>Revoke token</button>
    </fieldset>
    <p role="status">{message}</p>
  </section>;
}
