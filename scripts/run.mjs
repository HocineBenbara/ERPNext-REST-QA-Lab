import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import newman from 'newman';
import { startMock, demoValues } from './mock.mjs';

const demo = process.argv.includes('--demo');
const billing = process.argv.includes('--billing');
const template = JSON.parse(await readFile('postman/ERPNext-QA.postman_environment.json','utf8'));
const collection = JSON.parse(await readFile(billing ? 'postman/ERPNext-Billing.postman_collection.json' : 'postman/ERPNext-REST-QA.postman_collection.json','utf8'));
const mock = demo ? await startMock() : undefined;
const env = Object.fromEntries(template.values.map(({key,value}) => [
  key, demo ? (demoValues[key] ?? value) : (process.env['ERP_' + key.replace(/[A-Z]/g, c => '_' + c).toUpperCase()] ?? value)
]));
if (demo) env.baseUrl = mock.baseUrl;

if (billing && (demo || env.allowPosting !== 'true' || env.company !== 'QA Lab')) throw Error('Activer ERP_ALLOW_POSTING sur QA Lab uniquement');
const required = ['apiKey','apiSecret','expectedUser','readerKey','readerSecret','readerUser','customer','company','itemCode','currency'];
const url = new URL(env.baseUrl);
if (env.allowWrites !== 'true' || required.some(key => !env[key]) || env.expectedUser === env.readerUser ||
    !/^https?:$/.test(url.protocol) || url.origin !== env.baseUrl ||
    !Number.isFinite(Number(env.rate)) || Number(env.rate) <= 0) {
  throw new Error('Configuration incomplète ou invalide. Consultez .env.example et README.md.');
}

const date = new Date().toISOString();
const id = date.replace(/[:.]/g,'-') + '-' + randomUUID().slice(0,8);
const dir = join('Test_Results/ERPNext',billing ? 'billing' : '',id);
await mkdir(dir,{recursive:true});
const environment = {...template, values: template.values.map(entry => ({...entry, value: env[entry.key]}))};
const labels = (await import('./report.mjs')).render;

try {
  const summary = await new Promise((resolve,reject) => newman.run({
    collection, environment, reporters: [], ...(billing ? {bail:"failure"} : {}), timeoutRequest: 20000, timeout: 300000
  }, (err, result) => err ? reject(err) : resolve(result)));
  const byName = new Map(summary.run.executions.map(ex => [ex.item.name, ex]));
  const rows = collection.item.flatMap(folder => folder.item.map(item => {
    const ex = byName.get(item.name);
    const result = ex?.assertions?.length && ex.assertions.every(a => !a.error && !a.skipped) && !ex.requestError && ex.response;
    return {
      checks: (ex?.assertions ?? []).map(a=>({label:a.assertion,pass:!a.error&&!a.skipped})),
      name: item.name, category: folder.name, method: item.request.method,
      state: !ex ? 'NON EXÉCUTÉ' : result ? 'RÉUSSI' : 'ÉCHEC',
      code: ex?.response?.code ?? null, ms: ex?.response?.responseTime ?? null
    };
  }));
  const failures = summary.run.failures.length;
  const pass = !failures && rows.every(row => row.state === 'RÉUSSI');
  const reference = summary.run.executions.find(ex => ex.item.name.startsWith('API-04'))?.request.body.raw?.match(/QA-[a-f0-9-]{36}/i)?.[0];
  const report = { reference: /^QA-[a-f0-9-]{36}$/i.test(reference) ? reference : "?", id, date, demo, rows, pass, failures };
  const { html, junit } = labels(report);
  await Promise.all([
    writeFile(join(dir,'index.html'),html),
    writeFile(join(dir,'junit.xml'),junit),
    writeFile(join(dir,'summary.json'),JSON.stringify(report,null,2)+'\n')
  ]);
  await writeFile(join('Test_Results/ERPNext',billing ? 'billing' : '','latest.txt'), dir + '\n');
  console.log((pass ? 'RÉUSSI' : 'ÉCHEC') + ' | ' + join(dir,'index.html'));
  if (!pass) {
    for (const ex of summary.run.executions) {
      if (ex.assertions?.every(a=>!a.error) && ex.response?.code < 400) continue;
      let type;
      try { type = ex.response.json().exc_type; } catch {}
      console.error(ex.item.name, ex.response?.code, /^[a-zA-Z]+$/.test(type || '') ? type : '');
    }
    process.exitCode = 1;
  }
} finally {
  await mock?.close();
}


