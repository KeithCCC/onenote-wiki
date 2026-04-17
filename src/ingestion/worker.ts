import { AppConfig } from "../config.js";
import { GraphClient } from "../graph/graphClient.js";
import { OpenAiService } from "../services/openAiService.js";
import { SearchService } from "../services/searchService.js";
import { logger } from "../logger.js";
import { normalizeOneNoteHtml } from "./html.js";
import { chunkPage } from "./chunker.js";
import { contentHash } from "./hash.js";
import { IngestionStateStore } from "./stateStore.js";
import { IndexedChunk } from "../types.js";

export type SyncSummary = {
  seenPages: number;
  indexedPages: number;
  skippedPages: number;
  deletedPages: number;
  indexedChunks: number;
};

export class IngestionWorker {
  constructor(
    private readonly config: AppConfig,
    private readonly graphClient: GraphClient,
    private readonly openAi: OpenAiService,
    private readonly search: SearchService,
    private readonly stateStore = new IngestionStateStore(config.oneNote.statePath)
  ) {}

  async syncOnce(): Promise<SyncSummary> {
    await this.search.ensureIndex();

    const state = await this.stateStore.load();
    const pageMetadatas = await this.graphClient.listVisiblePages({
      notebookIds: this.config.oneNote.notebookIds,
      sectionIds: this.config.oneNote.sectionIds
    });
    const visiblePageIds = new Set(pageMetadatas.map((page) => page.id));

    const summary: SyncSummary = {
      seenPages: pageMetadatas.length,
      indexedPages: 0,
      skippedPages: 0,
      deletedPages: 0,
      indexedChunks: 0
    };

    for (const metadata of pageMetadatas) {
      const previous = state.pages[metadata.id];
      const lastModifiedTime = metadata.lastModifiedDateTime ?? metadata.createdDateTime ?? "";

      if (previous && previous.lastModifiedTime === lastModifiedTime) {
        summary.skippedPages += 1;
        continue;
      }

      try {
        const page = await this.graphClient.getPage(metadata);
        const normalizedText = normalizeOneNoteHtml(page.html);
        const hash = contentHash(normalizedText);

        if (previous && previous.contentHash === hash) {
          state.pages[metadata.id] = {
            ...previous,
            lastModifiedTime: page.lastModifiedTime
          };
          summary.skippedPages += 1;
          continue;
        }

        const chunks = chunkPage(page, normalizedText);
        const embeddings = await this.openAi.embed(chunks.map((chunk) => chunk.chunkText));
        const indexedChunks: IndexedChunk[] = chunks.map((chunk, index) => ({
          ...chunk,
          embedding: embeddings[index]
        }));

        if (previous) {
          await this.search.deleteChunkIds(previous.chunkIds);
        }
        await this.search.upsertChunks(indexedChunks);

        state.pages[metadata.id] = {
          pageId: metadata.id,
          lastModifiedTime: page.lastModifiedTime,
          contentHash: hash,
          chunkIds: indexedChunks.map((chunk) => chunk.id)
        };

        summary.indexedPages += 1;
        summary.indexedChunks += indexedChunks.length;
      } catch (error) {
        logger.error({ error, pageId: metadata.id, title: metadata.title }, "Failed to ingest OneNote page");
      }
    }

    for (const [pageId, previous] of Object.entries(state.pages)) {
      if (!visiblePageIds.has(pageId)) {
        await this.search.deleteChunkIds(previous.chunkIds);
        delete state.pages[pageId];
        summary.deletedPages += 1;
      }
    }

    await this.stateStore.save(state);
    logger.info(summary, "OneNote ingestion completed");
    return summary;
  }

  startInterval(): NodeJS.Timeout {
    const intervalMs = this.config.oneNote.ingestionIntervalMinutes * 60 * 1000;
    void this.syncOnce();
    return setInterval(() => {
      void this.syncOnce();
    }, intervalMs);
  }
}
