import { PageChunk, OneNotePage } from "../types.js";
import { contentHash } from "./hash.js";

export type ChunkingOptions = {
  maxWords: number;
  overlapWords: number;
};

const defaultOptions: ChunkingOptions = {
  maxWords: 700,
  overlapWords: 100
};

export function chunkPage(page: OneNotePage, normalizedText: string, options: Partial<ChunkingOptions> = {}): PageChunk[] {
  const resolved = { ...defaultOptions, ...options };
  const hash = contentHash(normalizedText);
  const sections = splitByHeading(normalizedText);
  const chunks: string[] = [];

  for (const section of sections) {
    const words = section.split(/\s+/).filter(Boolean);
    if (words.length <= resolved.maxWords) {
      chunks.push(section);
      continue;
    }

    let start = 0;
    while (start < words.length) {
      const end = Math.min(start + resolved.maxWords, words.length);
      chunks.push(words.slice(start, end).join(" "));
      if (end === words.length) {
        break;
      }
      start = Math.max(end - resolved.overlapWords, start + 1);
    }
  }

  return chunks
    .map((chunkText) => chunkText.trim())
    .filter(Boolean)
    .map((chunkText, index) => ({
      id: encodeSearchKey(`${page.id}:${index}`),
      pageId: page.id,
      chunkOrdinal: index,
      chunkText,
      title: page.title,
      notebook: page.notebookName,
      section: page.sectionName,
      pageUrl: page.pageUrl,
      lastModifiedTime: page.lastModifiedTime,
      sourceType: "onenote",
      contentHash: hash,
      allowedGroupIds: []
    }));
}

function splitByHeading(text: string): string[] {
  const lines = text.split(/\r?\n/);
  const sections: string[] = [];
  let current: string[] = [];

  for (const line of lines) {
    const isHeading = line.length <= 120 && !line.endsWith(".") && current.join(" ").split(/\s+/).length > 120;
    if (isHeading && current.length > 0) {
      sections.push(current.join("\n"));
      current = [line];
    } else {
      current.push(line);
    }
  }

  if (current.length > 0) {
    sections.push(current.join("\n"));
  }

  return sections;
}

function encodeSearchKey(value: string): string {
  return Buffer.from(value, "utf8").toString("base64url");
}
