"use client";

import { useSelectedLayoutSegment } from "next/navigation";

export default function Shell({
  children,
  storefront,
}: {
  children: React.ReactNode;
  storefront: React.ReactNode;
}) {
  return useSelectedLayoutSegment() === "docs" ? children : storefront;
}
