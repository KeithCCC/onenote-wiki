import express from "express";
import helmet from "helmet";
import { pinoHttp } from "pino-http";
import { CloudAdapter, ConfigurationBotFrameworkAuthentication } from "botbuilder";
import { loadConfig } from "./config.js";
import { createServices } from "./appFactory.js";
import { OneNoteWikiTeamsBot } from "./bot/teamsBot.js";
import { logger } from "./logger.js";

const config = await loadConfig();
const services = createServices(config);
const app = express();

app.use(helmet());
app.use(express.json({ limit: "2mb" }));
app.use(
  pinoHttp({
    logger,
    redact: ["req.headers.authorization"]
  })
);

app.get("/health", (_req, res) => {
  res.json({ ok: true });
});

app.post("/api/ask", async (req, res, next) => {
  try {
    const question = String(req.body?.question ?? "").trim();
    if (!question) {
      res.status(400).json({ error: "question is required" });
      return;
    }
    const answer = await services.rag.ask(question);
    res.json(answer);
  } catch (error) {
    next(error);
  }
});

app.post("/api/sync", async (_req, res, next) => {
  try {
    const summary = await services.ingestion.syncOnce();
    res.json(summary);
  } catch (error) {
    next(error);
  }
});

const botFrameworkAuthentication = new ConfigurationBotFrameworkAuthentication({
  MicrosoftAppId: config.microsoft.appId ?? "",
  MicrosoftAppPassword: config.microsoft.appPassword ?? "",
  MicrosoftAppType: config.microsoft.appType,
  MicrosoftAppTenantId: config.microsoft.appTenantId ?? ""
});
const adapter = new CloudAdapter(botFrameworkAuthentication);
adapter.onTurnError = async (context, error) => {
  logger.error({ error }, "Unhandled bot turn error");
  await context.sendActivity("OneNote Wiki 検索で予期しないエラーが発生しました。");
};

const bot = new OneNoteWikiTeamsBot(services.rag);
app.post("/api/messages", async (req, res) => {
  await adapter.process(req, res, async (context) => bot.run(context));
});

app.use((error: unknown, _req: express.Request, res: express.Response, next: express.NextFunction) => {
  void next;
  logger.error({ error }, "HTTP request failed");
  res.status(500).json({ error: "internal_server_error" });
});

services.ingestion.startInterval();

app.listen(config.port, () => {
  logger.info({ port: config.port, publicBaseUrl: config.publicBaseUrl }, "OneNote Wiki RAG service started");
});
