import { createRequire } from 'module'; const puppeteer = createRequire('/workspace/projects/homepage/shotter/package.json')('puppeteer-core');
const browser = await puppeteer.launch({executablePath:'/usr/bin/google-chrome', headless:true, args:['--no-sandbox']});
for (const w of [390, 600]) {
const page = await browser.newPage();
await page.setViewport({width:w,height:844});
await page.goto('http://127.0.0.1:18767/사무소/', {waitUntil:'networkidle0'});
console.log(w, await page.evaluate(() => {
  const out = {};
  for (const s of ['.roster-row.is-1 .person-emblem', '.lab-row .person-emblem', '.roster-row.is-1 .person-emblem img', '.lab-row .person-emblem img', '.lab-row .person-emblem-slot', '.lab-row']) {
    const e = document.querySelector(s); const b = e.getBoundingClientRect(); const cs = getComputedStyle(e);
    out[s] = {box:[b.left,b.top,b.right,b.bottom].map(Math.round), w: cs.width, h: cs.height, ar: cs.aspectRatio, pos: cs.position};
  }
  return JSON.stringify(out, null, 1);
}));
await page.close(); }
await browser.close();
