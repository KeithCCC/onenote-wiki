import { OpenAiService } from "../services/openAiService.js";
import { SearchService } from "../services/searchService.js";
import { RagAnswer, SearchHit } from "../types.js";

export class RagService {
  constructor(private readonly openAi: OpenAiService, private readonly search: SearchService) {}

  async ask(question: string): Promise<RagAnswer> {
    const [embedding] = await this.openAi.embed([question]);
    const hits = await this.search.hybridSearch(question, embedding, 5);

    if (hits.length === 0) {
      return {
        answer: "OneNote Wiki から関連する根拠を見つけられませんでした。",
        citations: [],
        confidence: "weak"
      };
    }

    const prompt = buildPrompt(question, hits);
    const answer = await this.openAi.answer(prompt);
    const weak = /見つかりません|not found|cannot answer|根拠/.test(answer) && answer.length < 200;

    return {
      answer,
      citations: hits,
      confidence: weak ? "weak" : "grounded"
    };
  }
}

function buildPrompt(question: string, hits: SearchHit[]): string {
  const sources = hits
    .map(
      (hit, index) => `Source ${index + 1}
Title: ${hit.title}
Notebook: ${hit.notebook}
Section: ${hit.section}
Url: ${hit.pageUrl}
Content:
${hit.chunkText}`
    )
    .join("\n\n---\n\n");

  return `Question:
${question}

Sources:
${sources}

Write a concise answer. Do not cite unsupported facts.`;
}
