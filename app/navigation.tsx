"use client";

import { Store, Sparkles, Settings2 } from "lucide-react";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

const destinations = [
  ["Discover", "/genie#discover", Store],
  ["Chat", "/genie#chat", Sparkles],
  ["Profile", "/profile", Settings2],
] as const;

export default function Navigation() {
  const path = usePathname();
  const [browsing, setBrowsing] = useState(false);
  useEffect(() => {
    const section = document.getElementById("discover");
    if (!section) return;
    const update = () => {
      setBrowsing(section.getBoundingClientRect().top < window.innerHeight / 2);
    };
    update();
    window.addEventListener("scroll", update, true);
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update, true);
      window.removeEventListener("resize", update);
    };
  }, [path]);
  const active = path === "/profile" ? "Profile" : browsing ? "Discover" : "Chat";
  return <nav aria-label="Main navigation">
    {destinations.map(([name, href, Icon]) =>
      <a key={name} href={href} aria-current={active === name ? "location" : undefined}>
        <Icon aria-hidden size={23}/>{name}
      </a>
    )}
  </nav>;
}
