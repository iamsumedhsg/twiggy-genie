"use client";
import { useEffect, useState } from "react";

export function useRequest() {
  const [message, setMessage] = useState("");
  // Keep server-rendered forms inert until their submit handlers are attached.
  const [pending, setPending] = useState(true);
  useEffect(() => setPending(false), []);
  async function send(action: string, data: object = {}) {
    if (action === "logout") window.dispatchEvent(new Event("twiggy:logout"));
    setPending(true);
    setMessage("Working…");
    try {
      const response = await fetch("/api/account/" + action, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data),
      });
      const result = await response.json();
      if (result.to) window.location.replace(result.to);
      setMessage(result.error ?? result.message ?? "");
      if (response.ok) return result;
    } catch {
      setMessage("Could not connect. Try again.");
    } finally {
      setPending(false);
    }
  }
  return { send, pending, message, setMessage };
}

export function Logout() {
  const { send, pending, message } = useRequest();
  return <div><button disabled={pending} onClick={() => send("logout")}>Log out</button>
    <span role="status">{message}</span></div>;
}
