import { describe, expect, it } from "vitest";
import { chunkPage } from "../src/ingestion/chunker.js";
import { OneNotePage } from "../src/types.js";

const page: OneNotePage = {
  id: "page-1",
  title: "Test page",
  notebookId: "notebook-1",
  notebookName: "Wiki",
  sectionId: "section-1",
  sectionName: "IT",
  pageUrl: "https://example.test/page",
  lastModifiedTime: "2026-04-17T00:00:00Z",
  html: ""
};

describe("chunkPage", () => {
  it("creates deterministic chunks with metadata and overlap", () => {
    const text = Array.from({ length: 25 }, (_, index) => `word${index}`).join(" ");
    const chunks = chunkPage(page, text, { maxWords: 10, overlapWords: 2 });

    expect(chunks).toHaveLength(3);
    expect(chunks[0].chunkText).toContain("word0");
    expect(chunks[1].chunkText).toContain("word8");
    expect(chunks[0].title).toBe("Test page");
    expect(chunks[0].sourceType).toBe("onenote");
    expect(chunks[0].contentHash).toBe(chunks[1].contentHash);
  });
});
