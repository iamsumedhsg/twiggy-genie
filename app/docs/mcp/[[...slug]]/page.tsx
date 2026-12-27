import { notFound } from "next/navigation";
import { Fragment } from "react";
import { DocsPage, DocsTitle, DocsDescription, DocsBody } from "fumadocs-ui/layouts/docs/page";
import { Tabs, Tab } from "fumadocs-ui/components/tabs";
import { CodeBlock, Pre } from "fumadocs-ui/components/codeblock";
import { Cards, Card } from "fumadocs-ui/components/card";
import { Plug, Terminal, ShieldCheck, MessagesSquare } from "lucide-react";
import { pages, base, introductions } from "../../../../lib/guide";

type Props = { params: Promise<{ slug?: string[] }> };
async function lookup({ params }: Props) {
  const slug = (await params).slug?.join("/") ?? "";
  return pages.find((p) => p.slug === slug) ?? notFound();
}
export async function generateMetadata(props: Props) {
  const page = await lookup(props);
  return { title: page.title + " · Twiggy Docs", description: page.description };
}

function Samples({ samples }: { samples: Record<string, string> }) {
  const blocks = Object.entries(samples).map(([title, code]) => (
    <CodeBlock key={title} title={title}>
      <Pre>
        <code>{code}</code>
      </Pre>
    </CodeBlock>
  ));
  return blocks.length === 1 ? (
    blocks[0]
  ) : (
    <Tabs items={Object.keys(samples)}>
      {blocks.map((block, i) => (
        <Tab key={i}>{block}</Tab>
      ))}
    </Tabs>
  );
}

type Schema = {
  type?: string;
  properties?: Record<string, Schema>;
  required?: string[];
  items?: Schema;
  anyOf?: Schema[];
  enum?: string[];
  const?: unknown;
  pattern?: string;
  format?: string;
  minimum?: number;
  exclusiveMinimum?: number;
  maximum?: number;
  minItems?: number;
  maxItems?: number;
  minLength?: number;
  maxLength?: number;
};
function describe(s: Schema): string {
  if (s.anyOf) return s.anyOf.map(describe).join(" or ");
  if (s.enum) return s.enum.join(" | ");
  if ("const" in s) return String(s.const);
  const min = s.minimum ?? s.minItems ?? s.minLength;
  const max = s.maximum ?? s.maxItems ?? s.maxLength;
  return [
    s.items ? describe(s.items) + "[]" : (s.format ?? s.type),
    min !== undefined ? "≥ " + min : "",
    s.exclusiveMinimum !== undefined ? "> " + s.exclusiveMinimum : "",
    max !== undefined && max < Number.MAX_SAFE_INTEGER ? "≤ " + max : "",
    s.format ? "" : s.pattern,
  ]
    .filter(Boolean)
    .join(" ");
}
function fields(schema: Schema, prefix = ""): React.ReactNode {
  return Object.entries(schema.properties ?? {}).map(([name, child]) => (
    <Fragment key={name}>
      <tr>
        <td>
          <code>{prefix + name}</code>
        </td>
        <td>{describe(child)}</td>
        <td>{schema.required?.includes(name) ? "Yes" : "Optional"}</td>
      </tr>
      {fields(child.items ?? child, prefix + name + (child.items ? "[]." : "."))}
    </Fragment>
  ));
}
export default async function Page(props: Props) {
  const { title, description, sections, tool, slug } = await lookup(props);
  const headings = tool ? ["Parameters", "Schemas"] : sections.map((s) => s.title);
  const toc = headings.map((title, i) => ({ title, url: "#part-" + i, depth: 2 }));
  return (
    <DocsPage toc={toc}>
      {tool && (
        <span className="badge">
          {tool.annotations?.readOnlyHint ? "Read only" : "Can change saved data"}
        </span>
      )}
      <DocsTitle>{title}</DocsTitle>
      <DocsDescription>{tool ? introductions[tool.name] ?? description : description}</DocsDescription>
      <DocsBody>
        {!slug && (
          <Cards>
            <Card
              icon={<Terminal />}
              title="Run the quickstart"
              href={base + "/quickstart"}
              description="Try all eight tools on a test account."
            />
            <Card
              icon={<Plug />}
              title="Connect an assistant"
              href={base + "/connect"}
              description="Claude, Cursor and ChatGPT availability."
            />
            <Card
              icon={<MessagesSquare />}
              title="Try a prompt"
              href={base + "/prompts"}
              description="Go from a craving to a cart."
            />
            <Card
              icon={<ShieldCheck />}
              title="Review checkout"
              href={base + "/safety"}
              description="See when Twiggy needs your approval."
            />
          </Cards>
        )}
        {sections.map(({ title, text, samples, link }, i) => (
          <section key={title}>
            <h2 id={"part-" + i}>{title}</h2>
            <p>{text}</p>
            {samples && <Samples samples={samples} />}
            {link && <a href={link[1]}>{link[0]} →</a>}
          </section>
        ))}
        {tool && (
          <>
            <p>{description}</p>
            <h2 id="part-0">Parameters</h2>
            <p>
              Nested fields apply when you supply the parent. The instructions above cover conditional
              requirements. Extra fields are rejected.
            </p>
            <div className="overflow-x-auto">
              <table>
                <thead>
                  <tr>
                    <th>Field</th>
                    <th>Type and limits</th>
                    <th>Required</th>
                  </tr>
                </thead>
                <tbody>{fields(tool.inputSchema as Schema)}</tbody>
              </table>
            </div>
            <p>
              <a href={base + "/safety"}>Review checkout and confirmation rules →</a>
            </p>
            <h2 id="part-1">Schemas</h2>
            <details>
              <summary>Show the registered JSON schemas and annotations</summary>
              <Samples
                samples={{
                  Input: JSON.stringify(tool.inputSchema, null, 2),
                  Output: JSON.stringify(tool.outputSchema, null, 2),
                  Annotations: JSON.stringify(tool.annotations, null, 2),
                }}
              />
            </details>
          </>
        )}
      </DocsBody>
    </DocsPage>
  );
}
