import type { Metadata } from "next";
import Link from "next/link";
import "./style.css";

export const metadata: Metadata = { title: "Twiggy Genie", description: "Your food ordering assistant" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>
    <a className="skip" href="#main">Skip to content</a>
    <header><div className="bar">
      <Link className="brand" href="/genie"><span aria-hidden="true">✳</span> Twiggy Genie</Link>
      <nav aria-label="Main navigation">
        <Link href="/genie">Genie</Link><Link href="/profile">Profile</Link>
        <Link href="/login">Log in</Link><Link className="signup" href="/signup">Sign up</Link>
      </nav>
    </div></header>
    <main id="main" tabIndex={-1}>{children}</main>
  </body></html>;
}
