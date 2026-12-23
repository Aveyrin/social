import frontMatter from "front-matter";

export function parseMarkdown(content) {
  const parsed = frontMatter(content);

  // Return front matter metadata and Markdown content
  return {
    metadata: parsed.attributes,
    content: parsed.body,
  };
}
