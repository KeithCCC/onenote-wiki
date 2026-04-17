import { promises as fs } from "node:fs";
import path from "node:path";

export type PageState = {
  pageId: string;
  lastModifiedTime: string;
  contentHash: string;
  chunkIds: string[];
};

export type IngestionState = {
  pages: Record<string, PageState>;
};

export class IngestionStateStore {
  constructor(private readonly filePath: string) {}

  async load(): Promise<IngestionState> {
    try {
      const content = await fs.readFile(this.filePath, "utf8");
      return JSON.parse(content) as IngestionState;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") {
        return { pages: {} };
      }
      throw error;
    }
  }

  async save(state: IngestionState): Promise<void> {
    await fs.mkdir(path.dirname(this.filePath), { recursive: true });
    await fs.writeFile(this.filePath, `${JSON.stringify(state, null, 2)}\n`);
  }
}
