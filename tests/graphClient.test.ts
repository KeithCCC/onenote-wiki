import { describe, expect, it, vi } from "vitest";
import { GraphClient } from "../src/graph/graphClient.js";

describe("GraphClient", () => {
  it("follows @odata.nextLink and applies notebook allowlist", async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            value: [
              {
                id: "p1",
                title: "Allowed",
                parentNotebook: { id: "n1", displayName: "Wiki" },
                parentSection: { id: "s1", displayName: "IT" }
              }
            ],
            "@odata.nextLink": "https://graph.example/next"
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            value: [
              {
                id: "p2",
                title: "Blocked",
                parentNotebook: { id: "n2", displayName: "Private" },
                parentSection: { id: "s2", displayName: "HR" }
              }
            ]
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        )
      );

    const client = new GraphClient(async () => "token", fetchImpl);
    const pages = await client.listVisiblePages({ notebookIds: ["n1"], sectionIds: [] });

    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(pages.map((page) => page.id)).toEqual(["p1"]);
  });
});
