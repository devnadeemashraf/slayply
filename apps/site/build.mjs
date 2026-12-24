import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url));
const ui = path.join(root, "../../packages/ui/src");

/** Where the site is served. Search engines and link previews need full addresses. */
export const SITE_URL = "https://slayply-site.onrender.com/";
const REPO_URL = "https://github.com/devnadeemashraf/slayply/";
const ZIP_URL = `${REPO_URL}releases/latest/download/slayply-extension.zip`;

const addressOf = (name) => (name === "index.html" ? SITE_URL : SITE_URL + name);
const quoted = (text) =>
  text.replace(
    /[&<>"]/g,
    (sign) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[sign],
  );
const plain = (html) =>
  html
    .replace(/<[^>]+>/g, "")
    .replaceAll("&amp;", "&")
    .replace(/\s+/g, " ")
    .trim();

/** A page is its own markup under a comment of `key: value` lines. */
function readPage(file) {
  const [, notes, body] =
    /^<!--\n([\s\S]*?)\n-->\n([\s\S]*)$/.exec(fs.readFileSync(file, "utf8")) ?? [];
  if (!notes) throw new Error(`${file} does not start with its title and description`);
  const about = Object.fromEntries(
    notes.split("\n").map((line) => {
      const at = line.indexOf(":");
      return [line.slice(0, at).trim(), line.slice(at + 1).trim()];
    }),
  );
  return { about, body };
}

/** The questions on the page, so what search engines read is what people read. */
const questionsIn = (body) =>
  [
    ...body.matchAll(
      /<details class="ask">\s*<summary>([\s\S]*?)<\/summary>([\s\S]*?)<\/details>/g,
    ),
  ].map(([, name, text]) => ({
    "@type": "Question",
    name: plain(name),
    acceptedAnswer: { "@type": "Answer", text: plain(text) },
  }));

const AUTHOR = {
  "@type": "Person",
  name: "Nadeem Ashraf",
  url: "https://github.com/devnadeemashraf",
};

/** Describes the page to search engines. It claims no ratings, users or results: there are none. */
function facts(name, { about, body }) {
  const url = addressOf(name);
  const graph = [];
  if (name === "index.html") {
    graph.push(
      {
        "@type": "WebSite",
        "@id": `${SITE_URL}#site`,
        url: SITE_URL,
        name: "Slayply",
        inLanguage: "en",
      },
      {
        "@type": "SoftwareApplication",
        "@id": `${SITE_URL}#app`,
        name: "Slayply",
        url: SITE_URL,
        description: about.description,
        applicationCategory: "BrowserApplication",
        operatingSystem: "Chrome on Windows, macOS, Linux and ChromeOS",
        isAccessibleForFree: true,
        offers: { "@type": "Offer", price: 0, priceCurrency: "USD" },
        license: "https://opensource.org/license/mit",
        downloadUrl: ZIP_URL,
        installUrl: `${SITE_URL}install.html`,
        screenshot: ["demo", "panel-match", "panel-answer", "panel-need", "panel-jobs"].map(
          (picture) => `${SITE_URL}media/${picture}.webp`,
        ),
        featureList: [...body.matchAll(/<h3 class="does">([\s\S]*?)<\/h3>/g)].map(([, text]) =>
          plain(text),
        ),
        author: AUTHOR,
        sameAs: REPO_URL,
      },
      {
        "@type": "VideoObject",
        name: "Slayply filling in a job application",
        description:
          "The real extension on a made-up application. The AI's replies are scripted for the film.",
        thumbnailUrl: `${SITE_URL}media/demo.webp`,
        contentUrl: `${SITE_URL}media/demo.webm`,
        uploadDate: `${about.updated}T00:00:00Z`,
      },
    );
  } else {
    graph.push({
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Slayply", item: SITE_URL },
        { "@type": "ListItem", position: 2, name: about.name, item: url },
      ],
    });
  }
  if (about.kind === "guide") {
    graph.push({
      "@type": "Article",
      headline: about.title,
      description: about.description,
      image: `${SITE_URL}media/card.png`,
      dateModified: about.updated,
      datePublished: about.updated,
      author: AUTHOR,
      mainEntityOfPage: url,
    });
  }
  const questions = questionsIn(body);
  if (questions.length > 0) graph.push({ "@type": "FAQPage", mainEntity: questions });
  // A closing tag inside the data would end the script early.
  return JSON.stringify({ "@context": "https://schema.org", "@graph": graph }).replaceAll(
    "<",
    "\\u003c",
  );
}

function render(layout, name, page) {
  const { about, body } = page;
  const hidden = about.index === "no";
  const found = hidden
    ? '<meta name="robots" content="noindex" />\n    <base href="/" />'
    : `<link rel="canonical" href="${addressOf(name)}" />
    <meta name="robots" content="max-image-preview:large" />
    <script type="application/ld+json">${facts(name, page)}</script>`;
  const fill = {
    title: quoted(about.title),
    description: quoted(about.description),
    url: addressOf(name),
    site: SITE_URL,
    found,
    main: body.trim(),
  };
  return layout
    .replace(/\{\{(\w+)\}\}/g, (_, key) => fill[key])
    .replaceAll(`<a href="${name}">`, `<a href="${name}" aria-current="page">`);
}

/**
 * Writes the hand-written pages to dist/ inside one shared layout, with the side panel's own styles
 * and fonts beside them, so the site and the extension share one design. No bundler: the site is
 * plain HTML, CSS and three small scripts.
 */
export function buildSite(srcDir = path.join(root, "src"), outDir = path.join(root, "dist")) {
  fs.rmSync(outDir, { recursive: true, force: true });
  fs.cpSync(srcDir, outDir, { recursive: true });
  fs.rmSync(path.join(outDir, "layout.html"));
  for (const name of ["theme.css", "components.css", "fonts"]) {
    fs.cpSync(path.join(ui, name), path.join(outDir, name), { recursive: true });
  }

  const layout = fs.readFileSync(path.join(srcDir, "layout.html"), "utf8");
  const listed = [];
  for (const name of fs.readdirSync(srcDir).filter((file) => file.endsWith(".html"))) {
    if (name === "layout.html") continue;
    const page = readPage(path.join(srcDir, name));
    fs.writeFileSync(path.join(outDir, name), render(layout, name, page));
    if (page.about.index !== "no")
      listed.push({ url: addressOf(name), updated: page.about.updated });
  }
  const urls = listed.map(
    ({ url, updated }) => `  <url><loc>${url}</loc><lastmod>${updated}</lastmod></url>\n`,
  );
  fs.writeFileSync(
    path.join(outDir, "sitemap.xml"),
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("")}</urlset>\n`,
  );
  fs.writeFileSync(
    path.join(outDir, "robots.txt"),
    `User-agent: *\nAllow: /\n\nSitemap: ${SITE_URL}sitemap.xml\n`,
  );
  return outDir;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  console.log(`site built to ${buildSite()}`);
}
