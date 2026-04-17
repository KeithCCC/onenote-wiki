import { OneNotePage, OneNotePageMetadata } from "../types.js";
import { logger } from "../logger.js";

export type GraphFetch = (url: string, init?: RequestInit) => Promise<Response>;

export class GraphClient {
  private readonly graphRoot = "https://graph.microsoft.com/v1.0";

  constructor(
    private readonly getAccessToken: () => Promise<string>,
    private readonly fetchImpl: GraphFetch = fetch
  ) {}

  async listVisiblePages(options: { notebookIds: string[]; sectionIds: string[] }): Promise<OneNotePageMetadata[]> {
    const select =
      "id,title,createdDateTime,lastModifiedDateTime,contentUrl,links,parentNotebook,parentSection";
    const pages = await this.getPaged<OneNotePageMetadata>(
      `${this.graphRoot}/me/onenote/pages?$top=100&$select=${select}&$expand=parentNotebook,parentSection`
    );

    return pages.filter((page) => {
      const notebookAllowed =
        options.notebookIds.length === 0 || options.notebookIds.includes(page.parentNotebook?.id ?? "");
      const sectionAllowed = options.sectionIds.length === 0 || options.sectionIds.includes(page.parentSection?.id ?? "");
      return notebookAllowed && sectionAllowed;
    });
  }

  async getPage(metadata: OneNotePageMetadata): Promise<OneNotePage> {
    const html = await this.getText(`${this.graphRoot}/me/onenote/pages/${encodeURIComponent(metadata.id)}/content`);
    return {
      id: metadata.id,
      title: metadata.title || "Untitled",
      notebookId: metadata.parentNotebook?.id ?? "",
      notebookName: metadata.parentNotebook?.displayName ?? "Unknown notebook",
      sectionId: metadata.parentSection?.id ?? "",
      sectionName: metadata.parentSection?.displayName ?? "Unknown section",
      pageUrl: metadata.links?.oneNoteWebUrl?.href ?? metadata.links?.oneNoteClientUrl?.href ?? metadata.contentUrl ?? "",
      lastModifiedTime: metadata.lastModifiedDateTime ?? metadata.createdDateTime ?? new Date(0).toISOString(),
      html
    };
  }

  private async getPaged<T>(url: string): Promise<T[]> {
    const values: T[] = [];
    let nextUrl: string | undefined = url;

    while (nextUrl) {
      const response: { value?: T[]; "@odata.nextLink"?: string } = await this.requestJson(nextUrl);
      values.push(...(response.value ?? []));
      nextUrl = response["@odata.nextLink"];
    }

    return values;
  }

  private async getText(url: string): Promise<string> {
    const response = await this.request(url, {
      headers: { Accept: "text/html" }
    });
    return response.text();
  }

  private async requestJson<T>(url: string): Promise<T> {
    const response = await this.request(url, {
      headers: { Accept: "application/json" }
    });
    return (await response.json()) as T;
  }

  private async request(url: string, init: RequestInit = {}): Promise<Response> {
    const maxAttempts = 5;
    let lastError: unknown;

    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      try {
        const token = await this.getAccessToken();
        const response = await this.fetchImpl(url, {
          ...init,
          headers: {
            ...(init.headers ?? {}),
            Authorization: `Bearer ${token}`
          }
        });

        if (response.ok) {
          return response;
        }

        if (![429, 500, 502, 503, 504].includes(response.status) || attempt === maxAttempts) {
          const body = await response.text();
          throw new Error(`Graph request failed: ${response.status} ${response.statusText} ${body}`);
        }

        const retryAfter = Number(response.headers.get("retry-after"));
        const delayMs = Number.isFinite(retryAfter) ? retryAfter * 1000 : 500 * 2 ** (attempt - 1);
        logger.warn({ status: response.status, attempt, delayMs, url }, "Retrying Microsoft Graph request");
        await delay(delayMs);
      } catch (error) {
        lastError = error;
        if (attempt === maxAttempts) {
          break;
        }
        const delayMs = 500 * 2 ** (attempt - 1);
        logger.warn({ error, attempt, delayMs, url }, "Retrying Microsoft Graph request after error");
        await delay(delayMs);
      }
    }

    throw lastError instanceof Error ? lastError : new Error("Graph request failed");
  }
}

const delay = (milliseconds: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, milliseconds));
