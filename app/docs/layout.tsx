import { RootProvider } from "fumadocs-ui/provider/next";
import { DocsLayout } from "fumadocs-ui/layouts/docs";
import { Soup } from "lucide-react";
import { pages } from "../../lib/guide";
import "./docs.css";

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <RootProvider>
      <div className="twiggy-docs flex min-h-screen flex-col">
        <DocsLayout
          nav={{
            title: (
              <span className="brand">
                <Soup />
                Twiggy Docs
              </span>
            ),
            url: "/docs/mcp",
          }}
          links={[{ text: "Open profile", url: "/profile", external: true }]}
          tree={{
            name: "Twiggy",
            children: pages.flatMap((p) => [
              ...(p.group ? [{ type: "separator" as const, name: p.group }] : []),
              { type: "page" as const, name: p.title, url: p.url },
            ]),
          }}
        >
          {children}
        </DocsLayout>
      </div>
    </RootProvider>
  );
}
