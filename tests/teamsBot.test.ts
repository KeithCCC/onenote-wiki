import { describe, expect, it } from "vitest";
import { formatAnswer } from "../src/bot/teamsBot.js";

describe("formatAnswer", () => {
  it("deduplicates citations and includes source links", () => {
    const text = formatAnswer("VPN は GlobalProtect を使います。", [
      { title: "VPN", section: "IT", pageUrl: "https://example.test/vpn" },
      { title: "VPN", section: "IT", pageUrl: "https://example.test/vpn" }
    ]);

    expect(text).toContain("VPN は GlobalProtect を使います。");
    expect(text.match(/https:\/\/example\.test\/vpn/g)).toHaveLength(1);
    expect(text).toContain("**根拠**");
  });
});
