import { chromium } from 'playwright';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';

const browser = await chromium.launch({ executablePath: process.env.ERP_CHROMIUM_PATH || undefined });
try {
  const page = await browser.newPage();
  for (const dir of process.argv.slice(2)) {
    const summary = JSON.parse(await readFile(resolve(dir,'summary.json')));
    await page.goto(pathToFileURL(resolve(dir,'index.html')).href);
    assert.equal(await page.locator('tbody tr').count(),30);
    assert.equal(await page.locator('td.good').count(),30);
    assert.ok((await page.innerText('header')).includes(summary.reference));
    assert.match(await page.innerText('header'),summary.demo ? /simulée/ : /réel/);
    if (await page.locator('section').evaluateAll(nodes=>nodes.some(n=>n.scrollWidth>n.clientWidth))) throw Error('Tableau tronqué');
    const dimensions = await page.evaluate(async () => {
      const results = [];
      for (const name of ['01-synthese','02-workflow','03-validations']) {
        const img = new Image();
        img.src = 'evidence/'+name+'.png';
        await img.decode();
        if(img.width<1000 || img.height<200) throw Error(name);
        results.push([img.width,img.height]);
      }
      const video = document.createElement('video');
      video.muted = true;
      video.src = 'evidence/demonstration.webm';
      document.body.append(video);
      video.playbackRate = 3;
      await video.play();
      await new Promise((ok,fail)=>{
        video.onended=ok;
        video.onerror=()=>fail(Error('Vidéo illisible'));
        setTimeout(()=>fail(Error('Lecture incomplète')),20000);
      });
      if(video.currentTime<9 || video.videoWidth!==1920 || video.videoHeight!==1080) throw Error('Vidéo incomplète');
      return [...results,video.currentTime];
    });
    console.log(dir,dimensions);
  }
} finally { await browser.close(); }

