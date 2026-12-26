"use client";
import { useEffect, useState } from "react";
import { centres, diets, restrictions, type Profile } from "../../lib/profile";
import { useRequest } from "../request";

export default function Editor({ profile, email = "Twiggy Genie" }: { profile?: Profile; email: string }) {
  const { send, pending, message } = useRequest();
  const [city, setCity] = useState(profile?.city ?? "Bengaluru");
  const [address, setAddress] = useState(profile?.address ?? "");
  const [confirmed, confirm] = useState(Boolean(profile?.address));
  const [names, setNames] = useState(profile ? [...profile.allergens, ...profile.unsupported].join(", ") : "");
  const allergens = names.split(",").map(item => item.trim()).filter(Boolean);
  const tracked = restrictions(allergens);
  return <>
    <section className="panel preferences">
      <div className="identity">
        <span aria-hidden>{email.slice(0, 1).toUpperCase()}</span>
        <div><h2>Your profile</h2>{email}</div>
      </div>
      <h3>Delivery details</h3>
      <form method="post" onSubmit={event => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        send("profile", { city, diet: data.get("diet"), budget: Number(data.get("budget")), allergens,
          location: address.trim() ? { address, confirmed, lat: Number(data.get("lat")), lng: Number(data.get("lng")) } : null });
      }}>
        <fieldset disabled={pending}>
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
          <h3>Food preferences</h3>
          <label>Diet<select name="diet" required defaultValue={profile?.diet ?? ""}>
            <option disabled value="">Choose a diet</option>
            {diets.map(diet => <option key={diet}>{diet}</option>)}</select></label>
          <label>Default budget (₹)<input name="budget" type="number" min="1" required defaultValue={profile?.budget} /></label>
          <label>Allergens (comma-separated)<input value={names} onChange={event => setNames(event.target.value)} placeholder="Nuts, milk, prawns" /></label>
          {tracked.allergens.length > 0 && <p>Tracked allergens include {tracked.allergens.join(", ")}.</p>}
          {tracked.unsupported.length > 0 && <p role="alert">Twiggy cannot check for {tracked.unsupported.join(", ")}.</p>}
          <button>Save profile</button>
          <p role="status">{message}</p>
        </fieldset>
      </form>
    </section>

  </>;
}

export function TokenPanel() {
  const [endpoint, setEndpoint] = useState("/mcp");
  useEffect(() => setEndpoint(location.origin + "/mcp"), []);
  const [token, setToken] = useState("");
  const { send, pending, message, setMessage } = useRequest();
  return <section className="panel developer"><h2>Developer options</h2>
    <h3>Personal MCP token</h3>
    <p>Connect a trusted client using Streamable HTTP and bearer authentication.</p>
    <label>Server URL<input readOnly value={endpoint} onFocus={e => e.target.select()} /></label>
    <p>Clients can edit your cart and place orders. Refresh Genie to see their changes.</p>
    <p>Keep this private. Revealing creates a token if you have none.</p>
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
