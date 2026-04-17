import { AzureOpenAI } from "openai";
import { AppConfig } from "../config.js";

export class OpenAiService {
  private readonly client: AzureOpenAI;

  constructor(private readonly config: AppConfig["azureOpenAi"]) {
    this.client = new AzureOpenAI({
      endpoint: config.endpoint,
      apiKey: config.apiKey,
      apiVersion: config.apiVersion
    });
  }

  async embed(texts: string[]): Promise<number[][]> {
    if (texts.length === 0) {
      return [];
    }

    const response = await this.client.embeddings.create({
      model: this.config.embeddingDeployment,
      input: texts
    });

    return response.data.map((item) => item.embedding);
  }

  async answer(prompt: string): Promise<string> {
    const response = await this.client.chat.completions.create({
      model: this.config.chatDeployment,
      temperature: 0.1,
      messages: [
        {
          role: "system",
          content:
            "You answer internal FMI OneNote wiki questions. Use only the supplied sources. If the sources do not support an answer, say that the answer was not found in the wiki. Answer in the user's language."
        },
        {
          role: "user",
          content: prompt
        }
      ]
    });

    return response.choices[0]?.message?.content?.trim() || "OneNote Wiki から根拠のある回答を生成できませんでした。";
  }
}
