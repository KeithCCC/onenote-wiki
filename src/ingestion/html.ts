import * as cheerio from "cheerio";

export function normalizeOneNoteHtml(html: string): string {
  const $ = cheerio.load(html);

  $("script, style, meta, link").remove();

  $("img").each((_, element) => {
    const alt = $(element).attr("alt")?.trim();
    const title = $(element).attr("title")?.trim();
    const replacement = [alt, title].filter(Boolean).join(" ");
    if (replacement) {
      $(element).replaceWith(`\n[image: ${replacement}]\n`);
    } else {
      $(element).remove();
    }
  });

  $("object").each((_, element) => {
    const attachment = $(element).attr("data-attachment")?.trim() ?? $(element).attr("data")?.trim();
    if (attachment) {
      $(element).replaceWith(`\n[attachment: ${attachment}]\n`);
    } else {
      $(element).remove();
    }
  });

  $("br, p, div, li, tr, h1, h2, h3, h4, h5, h6").append("\n");
  $("td, th").append(" | ");

  const text = $.root().text();
  return text
    .replace(/\u00a0/g, " ")
    .split(/\r?\n/)
    .map((line) => line.replace(/[ \t]+/g, " ").trim())
    .filter(Boolean)
    .join("\n");
}
