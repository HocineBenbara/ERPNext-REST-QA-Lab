import { readFile, mkdir, cp, mkdtemp, rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

const run = process.argv[2] ?? (await readFile('Test_Results/ERPNext/latest.txt','utf8')).trim();
const reportPath = resolve(run,'index.html');
const evidence = resolve(run,'evidence');
const temp = await mkdtemp(join(tmpdir(),'erpnext-video-'));
await mkdir(evidence,{recursive:true});
let browser;
try {
  browser = await chromium.launch({ executablePath: process.env.ERP_CHROMIUM_PATH || undefined });
  const ctx = await browser.newContext({
    viewport: {width:1920,height:1080},
    recordVideo: { dir:temp, size:{width:1920,height:1080} }
  });
  const page = await ctx.newPage();
  const video = page.video();
  try {
    await page.goto(pathToFileURL(reportPath).href);
    await page.getByRole('heading',{name:'ERPNext REST QA Lab'}).waitFor();
    await page.addStyleTag({content:'html {zoom: 1.45} * {cursor:none!important;caret-color:transparent!important} section {scroll-margin-top:14px}'});
    await page.screenshot({path:join(evidence,'01-synthese.png')});
    await page.waitForTimeout(3400);
    for (const [name, query] of [
      ['02-workflow', '03 Commandes et ventes'],
      ['03-validations','04 Validations et erreurs']
    ]) {
      const section = page.locator('section').filter({has:page.getByRole('heading',{name:query})});
      await section.evaluate(el => el.scrollIntoView({behavior:'smooth',block:'start'}));
      await page.waitForTimeout(1150);
      await section.screenshot({path:join(evidence,name+'.png')});
      await page.waitForTimeout(3000);
      if (name === '02-workflow') {
        await section.getByText('API-09 | Vérifier la facture et sa commande source',{exact:true}).evaluate(el => el.scrollIntoView({behavior:'smooth',block:'center'}));
        await section.locator('summary').filter({hasText:'API-09'}).evaluate(el => el.click());
        await page.waitForTimeout(4300);
        await section.locator('summary').filter({hasText:'API-09'}).evaluate(el => el.click());
      }
    }
  } finally {
    await ctx.close();
  }
  await cp(await video.path(),join(evidence,'demonstration.webm'));
  console.log(evidence);
} finally {
  await browser?.close();
  await rm(temp,{recursive:true,force:true});
}


