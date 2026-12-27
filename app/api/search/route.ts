import { createSearchAPI } from "fumadocs-core/search/server";
import { pages } from "../../../lib/guide";

export const { GET } = createSearchAPI("simple", {
  indexes: pages.map(({ title, description, url, sections, tool }) => ({
    title,
    description,
    url,
    content: tool
      ? Object.keys(tool.inputSchema.properties ?? {}).join(" ")
      : sections.map((s) => [s.title, s.text, ...Object.values(s.samples ?? {})].join(" ")).join(" "),
  })),
});
