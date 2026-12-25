"use client";

import { useState } from "react";

export function Fixture({ empty, loading, error }: { empty: string; loading: string; error: string }) {
  const [state, setState] = useState("empty");
  return <aside className="fixture" aria-label="Development fixture">
    <label>Development fixture
      <select value={state} onChange={event => setState(event.target.value)}>
        <option value="empty">Empty view</option>
        <option value="loading">Loading view</option>
        <option value="error">Error view</option>
      </select>
    </label>
    <p role="status">{state === "empty" ? empty : state === "loading" ? loading : error}</p>
  </aside>;
}
