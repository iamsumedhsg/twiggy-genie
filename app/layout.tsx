import type { Metadata } from "next";
import { currentUser } from "../lib/session";
import Navigation from "./navigation";
import "@fontsource-variable/bricolage-grotesque";
import "@fontsource-variable/spline-sans";
import "@fontsource/fira-code/500.css";
import "./style.css";

export const metadata: Metadata = { title: "Twiggy", description: "Discover restaurants and order food with Genie, your Twiggy assistant." };

export default async function Layout({ children }: { children: React.ReactNode }) {
  const owner = await currentUser();
  return <html lang="en"><body>
    <a className="skip" href="#main">Skip to content</a>
    {owner && <Navigation />}
    <main id="main" tabIndex={-1}>{children}</main>
  </body></html>;
}
