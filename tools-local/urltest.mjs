import { createRequire } from 'module'; const puppeteer = createRequire('/workspace/projects/homepage/shotter/package.json')('puppeteer-core');
const browser = await puppeteer.launch({executablePath:'/usr/bin/google-chrome', headless:true, args:['--no-sandbox']});
const page = await browser.newPage();
await page.setViewport({width:1440,height:900});
await page.goto('http://127.0.0.1:18768/사무소/', {waitUntil:'networkidle0'});
console.log('with url:', await page.evaluate(() => JSON.stringify({href: document.querySelector('.lab-link').getAttribute('href'), stateHidden: document.querySelector('.lab-state').hidden, cursor: getComputedStyle(document.querySelector('.lab-link')).cursor})));
await page.goto('http://127.0.0.1:18767/사무소/', {waitUntil:'networkidle0'});
console.log('without url:', await page.evaluate(() => JSON.stringify({href: document.querySelector('.lab-link').getAttribute('href'), stateHidden: document.querySelector('.lab-state').hidden, cursor: getComputedStyle(document.querySelector('.lab-link')).cursor})));
// alignment compare: left edges
console.log('align:', await page.evaluate(() => JSON.stringify({peopleH: document.querySelector('#people-h').getBoundingClientRect().left, labH: document.querySelector('#lab-h').getBoundingClientRect().left, raf: document.querySelector('.person-name').getBoundingClientRect().left, lab: document.querySelector('.lab-name').getBoundingClientRect().left, rafSize: getComputedStyle(document.querySelector('.person-name')).fontSize, labSize: getComputedStyle(document.querySelector('.lab-name')).fontSize, rafFont: getComputedStyle(document.querySelector('.person-name')).fontFamily, labFont: getComputedStyle(document.querySelector('.lab-name')).fontFamily})));
await page.setViewport({width:390,height:844});
await page.reload({waitUntil:'networkidle0'});
console.log('align mobile:', await page.evaluate(() => JSON.stringify({peopleH: document.querySelector('#people-h').getBoundingClientRect().left, labH: document.querySelector('#lab-h').getBoundingClientRect().left, raf: document.querySelector('.person-name').getBoundingClientRect().left, lab: document.querySelector('.lab-name').getBoundingClientRect().left})));
await browser.close();
