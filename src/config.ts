import "dotenv/config";
import { SecretClient } from "@azure/keyvault-secrets";
import { DefaultAzureCredential } from "@azure/identity";
import { z } from "zod";

const schema = z.object({
  port: z.coerce.number().int().positive().default(3978),
  publicBaseUrl: z.string().default("http://localhost:3978"),
  microsoft: z.object({
    tenantId: z.string().min(1),
    clientId: z.string().min(1),
    graphScopes: z.array(z.string()).min(1),
    graphTokenCachePath: z.string().default(".data/msal-cache.json"),
    appId: z.string().optional(),
    appPassword: z.string().optional(),
    appType: z.string().default("MultiTenant"),
    appTenantId: z.string().optional()
  }),
  oneNote: z.object({
    notebookIds: z.array(z.string()),
    sectionIds: z.array(z.string()),
    ingestionIntervalMinutes: z.coerce.number().int().positive().default(60),
    statePath: z.string().default(".data/ingestion-state.json")
  }),
  azureOpenAi: z.object({
    endpoint: z.string().url(),
    apiKey: z.string().min(1),
    apiVersion: z.string().default("2024-10-21"),
    embeddingDeployment: z.string().min(1),
    chatDeployment: z.string().min(1),
    embeddingDimensions: z.coerce.number().int().positive()
  }),
  azureSearch: z.object({
    endpoint: z.string().url(),
    apiKey: z.string().min(1),
    indexName: z.string().min(1)
  }),
  keyVaultUrl: z.string().url().optional()
});

export type AppConfig = z.infer<typeof schema>;

const splitCsv = (value: string | undefined): string[] =>
  value
    ? value
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean)
    : [];

export async function loadConfig(): Promise<AppConfig> {
  const raw = {
    port: process.env.PORT,
    publicBaseUrl: process.env.PUBLIC_BASE_URL,
    microsoft: {
      tenantId: process.env.MS_TENANT_ID,
      clientId: process.env.MS_CLIENT_ID,
      graphScopes: splitCsv(process.env.MS_GRAPH_SCOPES ?? "Notes.Read offline_access User.Read").flatMap((scope) =>
        scope.split(/\s+/).filter(Boolean)
      ),
      graphTokenCachePath: process.env.GRAPH_TOKEN_CACHE_PATH,
      appId: process.env.MICROSOFT_APP_ID,
      appPassword: process.env.MICROSOFT_APP_PASSWORD,
      appType: process.env.MICROSOFT_APP_TYPE,
      appTenantId: process.env.MICROSOFT_APP_TENANT_ID
    },
    oneNote: {
      notebookIds: splitCsv(process.env.ONENOTE_NOTEBOOK_IDS),
      sectionIds: splitCsv(process.env.ONENOTE_SECTION_IDS),
      ingestionIntervalMinutes: process.env.INGESTION_INTERVAL_MINUTES,
      statePath: process.env.INGESTION_STATE_PATH
    },
    azureOpenAi: {
      endpoint: process.env.AZURE_OPENAI_ENDPOINT,
      apiKey: process.env.AZURE_OPENAI_API_KEY,
      apiVersion: process.env.AZURE_OPENAI_API_VERSION,
      embeddingDeployment: process.env.AZURE_OPENAI_EMBEDDING_DEPLOYMENT,
      chatDeployment: process.env.AZURE_OPENAI_CHAT_DEPLOYMENT,
      embeddingDimensions: process.env.EMBEDDING_DIMENSIONS
    },
    azureSearch: {
      endpoint: process.env.AZURE_SEARCH_ENDPOINT,
      apiKey: process.env.AZURE_SEARCH_API_KEY,
      indexName: process.env.AZURE_SEARCH_INDEX
    },
    keyVaultUrl: process.env.AZURE_KEY_VAULT_URL || undefined
  };

  const parsed = schema.parse(raw);
  return resolveKeyVaultReferences(parsed);
}

async function resolveKeyVaultReferences(config: AppConfig): Promise<AppConfig> {
  if (!config.keyVaultUrl) {
    return config;
  }

  const client = new SecretClient(config.keyVaultUrl, new DefaultAzureCredential());
  const resolve = async (value: string | undefined): Promise<string | undefined> => {
    if (!value?.startsWith("kv:")) {
      return value;
    }
    const secret = await client.getSecret(value.slice(3));
    return secret.value;
  };

  return {
    ...config,
    microsoft: {
      ...config.microsoft,
      appPassword: await resolve(config.microsoft.appPassword)
    },
    azureOpenAi: {
      ...config.azureOpenAi,
      apiKey: (await resolve(config.azureOpenAi.apiKey)) ?? config.azureOpenAi.apiKey
    },
    azureSearch: {
      ...config.azureSearch,
      apiKey: (await resolve(config.azureSearch.apiKey)) ?? config.azureSearch.apiKey
    }
  };
}
