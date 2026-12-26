"use client";
import { useEffect, useState } from "react";

export function useRequest() {
  const [message, setMessage] = useState("");
  // Keep server-rendered forms inert until their submit handlers are attached.
  const [pending, setPending] = useState(true);
  useEffect(() => setPending(false), []);
  async function submit(action: string, data: object = {}) {
    if (action === "logout") window.dispatchEvent(new Event("twiggy:logout"));
    setPending(true);
    setMessage("Working…");
    try {
      const response = await fetch("/api/account/" + action, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data),
      });
      const result = await response.json();
      if (result.to) window.location.replace(result.to);
      if (response.ok) {
        setMessage(result.message ?? "");
        return { status: "ok" as const, result };
      }
      const error = result.error ?? "Request failed. Please retry.";
      setMessage(error);
      if (response.status === 400 && result.reason)
        return { status: "refused" as const, reason: String(result.reason), error: String(error) };
      return { status: "unknown" as const };
    } catch {
      setMessage("Could not connect. Try again.");
      return { status: "unknown" as const };
    } finally {
      setPending(false);
    }
  }
  async function send(action: string, data: object = {}) {
    const outcome = await submit(action, data);
    if (outcome.status === "ok") return outcome.result;
  }
  return { send, submit, pending, message, setMessage };
}

export function Logout() {
  const { send, pending, message } = useRequest();
  return <div><button disabled={pending} onClick={() => send("logout")}>Log out</button>
    <span role="status">{message}</span></div>;
}
