import { createRequire } from 'module'; const puppeteer = createRequire('/workspace/projects/homepage/shotter/package.json')('puppeteer-core');
const browser = await puppeteer.launch({executablePath:'/usr/bin/google-chrome', headless:true, args:['--no-sandbox']});
const base = process.argv[2];
for (const [w,h] of [[1440,900],[390,844]]) {
  const page = await browser.newPage();
  await page.setViewport({width:w,height:h});
  const errs=[]; page.on('console', m=>{ if(m.type()==='error') errs.push(m.text()); }); page.on('pageerror', e=>errs.push(String(e)));
  page.on('response', r=>{ if(r.status()>=400) errs.push(r.status()+' '+r.url()); });
  await page.goto(base + '/사무소/', {waitUntil:'networkidle0'});
  const info = await page.evaluate(() => {
    const q = s => { const e=document.querySelector(s); if(!e) return null; const b=e.getBoundingClientRect(); return [Math.round(b.left),Math.round(b.top),Math.round(b.right),Math.round(b.bottom)]; };
    return {peopleH:q('#people-h'), raf:q('.person-name'), rafEmblem:q('.roster-row.is-1 .person-emblem'), labRule: [...document.querySelectorAll('.lv')].map(e=>Math.round(e.getBoundingClientRect().top)), labH:q('#lab-h'), labState:q('.lab-state'), labName:q('.lab-name'), labEmblem:q('.lab-row .person-emblem'), linkHref: document.querySelector('.lab-link').getAttribute('href'), cursor: getComputedStyle(document.querySelector('.lab-link')).cursor};
  });
  console.log('collapsed', w, JSON.stringify(info), 'errors', JSON.stringify(errs));
  // expand members by clicking Raf Lippi
  await page.click('.person-name button');
  await new Promise(r=>setTimeout(r, 900));
  const ex = await page.evaluate(() => {
    const q = s => { const e=document.querySelector(s); if(!e) return null; const b=e.getBoundingClientRect(); return [Math.round(b.left),Math.round(b.top),Math.round(b.right),Math.round(b.bottom)]; };
    return {branch:q('#roster > .roster-branch'), labSec:q('.lab-sec'), expanded: document.querySelector('.person-name button').getAttribute('aria-expanded'), names:[...document.querySelectorAll('#roster .people-label')].map(e=>e.textContent.trim())};
  });
  console.log('expanded', w, JSON.stringify(ex));
  await page.screenshot({path: `/workspace/raflippi-homepage-lab-banner/shots/after-expanded-${w}.png`, fullPage: true});
  await page.close();
}
// other pages console check
for (const p of ['/', '/기록/', '/소개/']) {
  const page = await browser.newPage();
  const errs=[]; page.on('pageerror', e=>errs.push(String(e)));
  await page.goto(base + p, {waitUntil:'networkidle0'});
  console.log(p, 'errors', JSON.stringify(errs));
  await page.close();
}
await browser.close();
