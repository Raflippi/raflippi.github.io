import { createRequire } from 'module'; const puppeteer = createRequire('/workspace/projects/homepage/shotter/package.json')('puppeteer-core');
const browser = await puppeteer.launch({executablePath:'/usr/bin/google-chrome', headless:true, args:['--no-sandbox']});
const page = await browser.newPage();
await page.setViewport({width:1440,height:900});
await page.goto(process.argv[2], {waitUntil:'networkidle0'});
console.log(await page.evaluate(() => [...document.querySelectorAll('.lv')].map(e => { const b=e.getBoundingClientRect(); return [e.className, e.parentElement.className, Math.round(b.top), Math.round(b.left), Math.round(b.right)]; })));
console.log(await page.evaluate(() => document.querySelector('main').innerHTML));
await browser.close();
