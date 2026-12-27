import DeliveryProvider from "./orders/floating";
import { deliveryUpdates } from "../lib/commerce";
import { database } from "../lib/db";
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
  const content = <main id="main" tabIndex={-1}>{children}</main>;
  return <html lang="en"><body>
    <a className="skip" href="#main">Skip to content</a>
    {owner && <Navigation />}
    {owner ? <DeliveryProvider initial={await deliveryUpdates(database(), owner)}>{content}</DeliveryProvider> : content}
  </body></html>;
}
