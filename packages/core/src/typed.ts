/**
 * Turns an AI's reply into what a person would type on a keyboard: straight quotes, no long dashes,
 * no bullets, no markdown, no emoji. Asking a model for this works most of the time; this works
 * every time, so it runs on every reply before it is checked, shown or filled in.
 *
 * Letters of every language are kept, and so are the joiners that Persian and Hindi need.
 */
export function typed(text: string): string {
  return (
    text
      .normalize("NFC")
      .replace(/\r\n?/g, "\n")
      // Invisible characters, and spaces that are not the space bar.
      .replace(/[\u00AD\u200B\u2060\uFEFF]/g, "")
      .replace(/[\u00A0\u2000-\u200A\u202F\u205F]/g, " ")
      .replace(/[\u2018\u2019\u201A\u201B\u2032]/g, "'")
      .replace(/[\u201C\u201D\u201E\u201F\u2033]/g, '"')
      .replace(/\u2026/g, "...")
      .replace(
        /(?![\u00A9\u00AE\u2122])\p{Extended_Pictographic}(?:\uFE0F|\u200D|\p{Emoji_Modifier}|\p{Extended_Pictographic})*/gu,
        "",
      )
      // Markdown and list marks.
      .replace(/^[ \t]*(?:#{1,6}|[-*\u2022\u25AA\u25CF\u25E6\u2013\u2014])[ \t]+/gm, "")
      .replace(/\*\*([^*\n]+)\*\*/g, "$1")
      .replace(/`([^`\n]+)`/g, "$1")
      .replace(/[ \t]*[\u2192\u21D2\u279C][ \t]*/g, " to ")
      // A dash inside a range or a compound is a hyphen. A dash between clauses is a comma.
      .replace(/[\u2010\u2011]/g, "-")
      .replace(/(\d)[ \t]*[\u2012-\u2015\u2212][ \t]*(?=\d)/g, "$1-")
      .replace(/\u2212(?=\d)/g, "-")
      .replace(/([\p{L}\p{N}])[\u2012\u2013](?=[\p{L}\p{N}])/gu, "$1-")
      .replace(/[ \t]*[\u2012-\u2015\u2212][ \t]*/g, ", ")
      .replace(/([\p{L}\p{N}])--+(?=[\p{L}\p{N}])/gu, "$1, ")
      .replace(/[ \t]+-{1,3}[ \t]+/g, ", ")
      // Tidies what the swaps above can leave behind.
      .replace(/([.!?,;:]),(?=[ \t])/g, "$1")
      .replace(/,[ \t]*([.!?;:,])/g, "$1")
      .replace(/,[ \t]*$/gm, (mark) => mark.trimEnd())
      .replace(/[ \t]{2,}/g, " ")
      .replace(/[ \t]+$/gm, "")
      .replace(/\n{3,}/g, "\n\n")
      .trim()
  );
}
