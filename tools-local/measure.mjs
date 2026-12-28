import { createRequire } from 'module'; const puppeteer = createRequire('/workspace/projects/homepage/shotter/package.json')('puppeteer-core');
const url = process.argv[2];
const browser = await puppeteer.launch({executablePath:'/usr/bin/google-chrome', headless:true, args:['--no-sandbox']});
for (const [w,h] of [[1440,900],[390,844]]) {
  const page = await browser.newPage();
  await page.setViewport({width:w,height:h});
  const errs=[]; page.on('console', m=>{ if(m.type()==='error') errs.push(m.text()); }); page.on('pageerror', e=>errs.push(String(e)));
  await page.goto(url, {waitUntil:'networkidle0'});
  const out = await page.evaluate(() => {
    const sels = ['.site-header','.page-head','h1','.lv','.people-sec','.people-h','.roster','.roster-row.is-1','.person-name','.roster-row.is-1 .person-emblem','.roster-branch','.site-footer','footer'];
    const res = {};
    for (const s of sels) { const el = document.querySelector(s); if (!el) { res[s]=null; continue; } const b = el.getBoundingClientRect(); res[s] = [Math.round(b.left), Math.round(b.top), Math.round(b.right), Math.round(b.bottom), Math.round(b.width), Math.round(b.height)]; }
    const em = document.querySelector('.roster-row.is-1 .person-emblem'); if (em) res.emblemOpacity = getComputedStyle(em).opacity;
    return res;
  });
  console.log(w, JSON.stringify(out, null, 0), 'errors:', JSON.stringify(errs));
  await page.close();
}
await browser.close();
