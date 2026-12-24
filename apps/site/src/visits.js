// Counts visits to the live site with GoatCounter, so we know whether anyone finds it. It sets no
// cookie, stores nothing in the browser and cannot follow a person from site to site. It stays quiet
// for anyone whose browser asks not to be tracked. Only this website has it, never the extension.
const COUNTER = "https://slayply.goatcounter.com/count";
const LIVE_HOST = "slayply-site.onrender.com";

const saysNo = navigator.globalPrivacyControl === true || navigator.doNotTrack === "1";

function countVisit() {
  const address = document.querySelector('link[rel="canonical"]')?.href ?? location.href;
  const visit = new URLSearchParams({
    p: new URL(address).pathname,
    t: document.title,
    r: document.referrer,
    q: location.search,
    s: String(screen.width),
    rnd: Math.random().toString(36).slice(2, 8),
  });
  navigator.sendBeacon(`${COUNTER}?${visit}`);
}

if (location.hostname === LIVE_HOST && !saysNo && !navigator.webdriver) {
  // A page the browser loads ahead of time is a visit only once someone opens it.
  if (document.prerendering) {
    document.addEventListener("prerenderingchange", countVisit, { once: true });
  } else countVisit();
}
