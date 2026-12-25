import { Fixture } from "../fixture";

export default function Profile() {
  return <div className="account"><h1>Your profile</h1>
    <section className="panel"><h2>Delivery details</h2>
      <form><fieldset disabled>
        <label>City<input autoComplete="address-level2" /></label>
        <label>Delivery address<textarea autoComplete="street-address" rows={3} /></label>
        <button type="button">Save profile</button>
      </fieldset></form>
    </section>
    <Fixture empty="No profile details saved." loading="Loading your profile…" error="Your profile could not be loaded." />
  </div>;
}
