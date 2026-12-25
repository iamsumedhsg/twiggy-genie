import Link from "next/link";
import { Fixture } from "./fixture";

export function Account({ signup }: { signup: boolean }) {
  return <div className="account"><h1>{signup ? "Create an account" : "Welcome back"}</h1>
    <section className="panel">
      <h2>{signup ? "Sign up" : "Log in"}</h2>
      <form><fieldset disabled>
        <label>Email address<input type="email" autoComplete="email" /></label>
        <label>Password<input type="password" autoComplete={signup ? "new-password" : "current-password"} /></label>
        <button type="button">{signup ? "Create account" : "Log in"}</button>
      </fieldset></form>
      <p>{signup ? "Already have an account?" : "New to Twiggy Genie?"} <Link href={signup ? "/login" : "/signup"}>{signup ? "Log in" : "Sign up"}</Link></p>
    </section>
    <Fixture empty="Account access is in development." loading="Checking account details…" error="Account access is unavailable." />
  </div>;
}
