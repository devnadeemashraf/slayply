// Reads the newest version, the downloads and the stars from GitHub. The pages work without them:
// the links go to GitHub, and the numbers stay hidden.
const REPO = "https://api.github.com/repos/devnadeemashraf/slayply";
// Version 1 worked differently from what this page describes, so it is never named here.
const TAG = /^v(?:[2-9]|\d{2,})\.\d+\.\d+$/;
const ZIP = "slayply-extension.zip";

const ask = async (url) => {
  const response = await fetch(url, { headers: { Accept: "application/vnd.github+json" } });
  if (!response.ok) throw new Error(`GitHub answered ${response.status}`);
  return response.json();
};
const amount = (number, one) => `${number.toLocaleString("en")} ${number === 1 ? one : `${one}s`}`;

const releaseLink = document.getElementById("release-link");
const numbers = document.getElementById("numbers");

async function showRelease(releases) {
  const newest = releases.find(({ draft, prerelease }) => !draft && !prerelease);
  if (!releaseLink || !TAG.test(newest?.tag_name)) return;
  releaseLink.textContent = `Latest release: ${newest.tag_name}`;
  releaseLink.href = `https://github.com/devnadeemashraf/slayply/releases/tag/${newest.tag_name}`;
}

async function showNumbers(releases) {
  if (!numbers) return;
  const { stargazers_count: stars } = await ask(REPO);
  const downloads = releases
    .flatMap(({ assets }) => assets)
    .filter(({ name }) => name === ZIP)
    .reduce((sum, { download_count }) => sum + download_count, 0);
  if (!Number.isInteger(stars) || !Number.isInteger(downloads)) return;
  numbers.textContent = `So far: ${amount(downloads, "download")} and ${amount(stars, "star")}, straight from GitHub.`;
  numbers.hidden = false;
  // The open slot takes the number the next star will have.
  document.getElementById("next-star").textContent = (stars + 1).toLocaleString("en");
}

if (releaseLink || numbers) {
  ask(`${REPO}/releases?per_page=100`)
    .then((releases) => Promise.all([showRelease(releases), showNumbers(releases)]))
    .catch(() => {});
}
