"use client";

import { Store, Bike, Sparkles, Settings2 } from "lucide-react";
import { usePathname } from "next/navigation";

const destinations = [
  ["Discover", "/discover", Store],
  ["Chat", "/genie", Sparkles],
  ["Orders", "/orders", Bike],
  ["Profile", "/profile", Settings2],
] as const;

export default function Navigation() {
  const path = usePathname();
  return <nav aria-label="Main navigation">
    {destinations.map(([name, href, Icon]) =>
      <a key={name} href={href} aria-current={path === href ? "page" : undefined}>
        <Icon aria-hidden size={23}/>{name}
      </a>
    )}
  </nav>;
}
