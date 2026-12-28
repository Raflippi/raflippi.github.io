import { createRequire } from 'module'; const puppeteer = createRequire('/workspace/projects/homepage/shotter/package.json')('puppeteer-core');
const browser = await puppeteer.launch({executablePath:'/usr/bin/google-chrome', headless:true, args:['--no-sandbox']});
for (const base of ['http://127.0.0.1:18765', 'http://127.0.0.1:18767']) {
for (const w of [390, 360, 768, 1440]) {
  const page = await browser.newPage();
  await page.setViewport({width:w,height:844});
  await page.goto(base + '/사무소/', {waitUntil:'networkidle0'});
  const a = await page.evaluate(() => [document.documentElement.scrollWidth, document.body.scrollWidth, Math.round(document.querySelector('.roster-row.is-1 .person-emblem').getBoundingClientRect().right), document.querySelector('.lab-row .person-emblem') ? Math.round(document.querySelector('.lab-row .person-emblem').getBoundingClientRect().right) : null, getComputedStyle(document.body).overflowX, getComputedStyle(document.documentElement).overflowX]);
  await page.click('.person-name button');
  await new Promise(r=>setTimeout(r, 900));
  const b = await page.evaluate(() => [document.documentElement.scrollWidth, document.body.scrollWidth]);
  console.log(base, w, 'collapsed', JSON.stringify(a), 'expanded', JSON.stringify(b));
  await page.close();
}}
await browser.close();
