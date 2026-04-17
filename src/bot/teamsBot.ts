import { TeamsActivityHandler, TurnContext } from "botbuilder";
import { RagService } from "../rag/ragService.js";
import { logger } from "../logger.js";

export class OneNoteWikiTeamsBot extends TeamsActivityHandler {
  constructor(private readonly rag: RagService) {
    super();

    this.onMessage(async (context, next) => {
      const question = TurnContext.removeRecipientMention(context.activity)?.trim() || context.activity.text?.trim() || "";

      if (!question) {
        await context.sendActivity("検索したい内容を入力してください。");
        await next();
        return;
      }

      await context.sendActivity({ type: "typing" });

      try {
        const result = await this.rag.ask(question);
        await context.sendActivity(formatAnswer(result.answer, result.citations));
      } catch (error) {
        logger.error({ error }, "Teams bot failed to answer question");
        await context.sendActivity("OneNote Wiki 検索でエラーが発生しました。少し時間をおいて再試行してください。");
      }

      await next();
    });
  }
}

type Citation = {
  title: string;
  section: string;
  pageUrl: string;
};

export function formatAnswer(answer: string, citations: Citation[]): string {
  const unique = dedupeCitations(citations).slice(0, 5);
  const citationText =
    unique.length > 0
      ? unique.map((item, index) => `${index + 1}. [${escapeMarkdown(item.title)}](${item.pageUrl}) - ${escapeMarkdown(item.section)}`).join("\n")
      : "根拠ページは見つかりませんでした。";

  return `${answer}

**根拠**
${citationText}`;
}

function dedupeCitations(citations: Citation[]): Citation[] {
  const seen = new Set<string>();
  return citations.filter((citation) => {
    const key = citation.pageUrl || `${citation.title}:${citation.section}`;
    if (seen.has(key)) {
      return false;
    }
    seen.add(key);
    return true;
  });
}

function escapeMarkdown(text: string): string {
  return text.replace(/[[\]]/g, "\\$&");
}
