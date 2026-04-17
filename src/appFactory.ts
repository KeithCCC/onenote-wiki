import { AppConfig } from "./config.js";
import { GraphTokenProvider } from "./graph/tokenProvider.js";
import { GraphClient } from "./graph/graphClient.js";
import { OpenAiService } from "./services/openAiService.js";
import { SearchService } from "./services/searchService.js";
import { IngestionWorker } from "./ingestion/worker.js";
import { RagService } from "./rag/ragService.js";

export type AppServices = {
  tokenProvider: GraphTokenProvider;
  graphClient: GraphClient;
  openAi: OpenAiService;
  search: SearchService;
  ingestion: IngestionWorker;
  rag: RagService;
};

export function createServices(config: AppConfig): AppServices {
  const tokenProvider = new GraphTokenProvider(config.microsoft);
  const graphClient = new GraphClient(() => tokenProvider.getAccessToken());
  const openAi = new OpenAiService(config.azureOpenAi);
  const search = new SearchService(config.azureSearch, config.azureOpenAi.embeddingDimensions);
  const ingestion = new IngestionWorker(config, graphClient, openAi, search);
  const rag = new RagService(openAi, search);

  return {
    tokenProvider,
    graphClient,
    openAi,
    search,
    ingestion,
    rag
  };
}
