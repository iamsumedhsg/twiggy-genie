"use client";
import { Soup } from "lucide-react";
import Link from "next/link";
import { useRequest } from "./request";

export function Account({ signup }: { signup: boolean }) {
  const { send, pending, message } = useRequest();
  return <div className="account"><div className="wordmark"><Soup/>Twiggy Genie</div><h1>{signup ? "Create an account" : "Welcome back"}</h1>
    <section className="panel">
      <h2>{signup ? "Sign up" : "Log in"}</h2>
      <form method="post" onSubmit={event => {
        event.preventDefault();
        send(signup ? "signup" : "login", Object.fromEntries(new FormData(event.currentTarget)));
      }}><fieldset disabled={pending}>
        <label>Email address<input required name="email" type="email" autoComplete="email" /></label>
        <label>Password<input required name="password" minLength={8} maxLength={256} type="password" autoComplete={signup ? "new-password" : "current-password"} /></label>
        <button type="submit">{signup ? "Create account" : "Log in"}</button>
      </fieldset></form>
      <p>{signup ? "Already have an account?" : "New to Twiggy Genie?"} <Link href={signup ? "/login" : "/signup"}>{signup ? "Log in" : "Sign up"}</Link></p>
    </section>
    <p role="status">{message}</p>
  </div>;
}
