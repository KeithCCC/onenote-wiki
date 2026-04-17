import {
  AzureKeyCredential,
  SearchClient,
  SearchIndexClient,
  SearchIndex,
  SearchOptions
} from "@azure/search-documents";
import { AppConfig } from "../config.js";
import { IndexedChunk, SearchHit } from "../types.js";

type SearchDocument = IndexedChunk & {
  embedding: number[];
};

export class SearchService {
  private readonly credential: AzureKeyCredential;
  private readonly searchClient: SearchClient<SearchDocument>;
  private readonly indexClient: SearchIndexClient;

  constructor(private readonly config: AppConfig["azureSearch"], private readonly embeddingDimensions: number) {
    this.credential = new AzureKeyCredential(config.apiKey);
    this.searchClient = new SearchClient<SearchDocument>(config.endpoint, config.indexName, this.credential);
    this.indexClient = new SearchIndexClient(config.endpoint, this.credential);
  }

  async ensureIndex(): Promise<void> {
    const index: SearchIndex = {
      name: this.config.indexName,
      fields: [
        { name: "id", type: "Edm.String", key: true, filterable: true },
        { name: "pageId", type: "Edm.String", filterable: true, sortable: true },
        { name: "chunkOrdinal", type: "Edm.Int32", filterable: true, sortable: true },
        { name: "chunkText", type: "Edm.String", searchable: true },
        { name: "title", type: "Edm.String", searchable: true, filterable: true, sortable: true },
        { name: "notebook", type: "Edm.String", searchable: true, filterable: true, sortable: true },
        { name: "section", type: "Edm.String", searchable: true, filterable: true, sortable: true },
        { name: "pageUrl", type: "Edm.String" },
        { name: "lastModifiedTime", type: "Edm.DateTimeOffset", filterable: true, sortable: true },
        { name: "sourceType", type: "Edm.String", filterable: true },
        { name: "contentHash", type: "Edm.String", filterable: true },
        { name: "allowedGroupIds", type: "Collection(Edm.String)", filterable: true },
        {
          name: "embedding",
          type: "Collection(Edm.Single)",
          searchable: true,
          vectorSearchDimensions: this.embeddingDimensions,
          vectorSearchProfileName: "vector-profile"
        }
      ],
      vectorSearch: {
        algorithms: [{ name: "hnsw-config", kind: "hnsw" }],
        profiles: [{ name: "vector-profile", algorithmConfigurationName: "hnsw-config" }]
      },
      semanticSearch: {
        configurations: [
          {
            name: "semantic-config",
            prioritizedFields: {
              titleField: { name: "title" },
              contentFields: [{ name: "chunkText" }],
              keywordsFields: [{ name: "notebook" }, { name: "section" }]
            }
          }
        ]
      }
    };

    await this.indexClient.createOrUpdateIndex(index);
  }

  async upsertChunks(chunks: IndexedChunk[]): Promise<void> {
    if (chunks.length === 0) {
      return;
    }
    await this.searchClient.mergeOrUploadDocuments(chunks);
  }

  async deleteChunkIds(chunkIds: string[]): Promise<void> {
    if (chunkIds.length === 0) {
      return;
    }
    await this.searchClient.deleteDocuments("id", chunkIds);
  }

  async hybridSearch(query: string, embedding: number[], top = 5): Promise<SearchHit[]> {
    const options: SearchOptions<SearchDocument> = {
      top,
      select: ["id", "title", "notebook", "section", "pageUrl", "chunkText"],
      vectorSearchOptions: {
        queries: [
          {
            kind: "vector",
            vector: embedding,
            fields: ["embedding"],
            kNearestNeighborsCount: Math.max(top, 10)
          }
        ]
      }
    };

    const response = await this.searchClient.search(query, options);
    const results: SearchHit[] = [];

    for await (const item of response.results) {
      results.push({
        id: item.document.id,
        title: item.document.title,
        notebook: item.document.notebook,
        section: item.document.section,
        pageUrl: item.document.pageUrl,
        chunkText: item.document.chunkText,
        score: item.score
      });
    }

    return results;
  }
}
