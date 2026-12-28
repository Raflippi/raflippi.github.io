import { createRequire } from 'module'; const puppeteer = createRequire('/workspace/projects/homepage/shotter/package.json')('puppeteer-core');
const browser = await puppeteer.launch({executablePath:'/usr/bin/google-chrome', headless:true, args:['--no-sandbox']});
const page = await browser.newPage();
await page.setViewport({width:390,height:844});
await page.goto('http://127.0.0.1:18767/사무소/', {waitUntil:'networkidle0'});
console.log(await page.evaluate(() => {
  const s = document.querySelector('.lab-sec');
  const e = document.querySelector('.lab-row .person-emblem');
  return JSON.stringify({secClip: getComputedStyle(s).clipPath, emClip: getComputedStyle(e).clipPath, scroll: document.documentElement.scrollWidth, matches: matchMedia('(max-width: 768px)').matches});
}));
await page.screenshot({path:'/workspace/raflippi-homepage-lab-banner/shots/mobile-full.png', fullPage:true});
await browser.close();
