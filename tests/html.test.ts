import { describe, expect, it } from "vitest";
import { normalizeOneNoteHtml } from "../src/ingestion/html.js";

describe("normalizeOneNoteHtml", () => {
  it("keeps searchable text from headings, tables, attachments, and image alt text", () => {
    const html = `
      <html>
        <head><style>.hidden { display: none; }</style></head>
        <body>
          <h1>VPN 手順</h1>
          <p>GlobalProtect を起動します。</p>
          <table><tr><th>項目</th><th>値</th></tr><tr><td>URL</td><td>vpn.example</td></tr></table>
          <img alt="接続成功画面" />
          <object data-attachment="vpn-guide.pdf"></object>
          <script>alert("x")</script>
        </body>
      </html>`;

    const text = normalizeOneNoteHtml(html);

    expect(text).toContain("VPN 手順");
    expect(text).toContain("GlobalProtect を起動します。");
    expect(text).toContain("項目 | 値");
    expect(text).toContain("[image: 接続成功画面]");
    expect(text).toContain("[attachment: vpn-guide.pdf]");
    expect(text).not.toContain("alert");
  });
});
