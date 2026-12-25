const esc = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function render({ id,reference,date,demo,rows,pass,failures }) {
  const executed = rows.filter(row => row.state !== 'NON EXÉCUTÉ');
  const duration = executed.map(row => row.ms).filter(ms => ms !== null).sort((a,b) => a-b);
  const median = duration.length ? duration[Math.ceil(duration.length/2)-1] + ' ms' : '—';
  const status = pass ? 'RÉUSSI' : 'ÉCHEC';
  const mode = demo ? 'Démonstration sur API simulée' : 'ERPNext réel';
  const html = `<!doctype html>
<html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>ERPNext REST QA Lab</title>
<style>
*{box-sizing:border-box} body{margin:0;background:#f1f5f8;color:#152c40;font:16px system-ui,sans-serif} main{max-width:1120px;margin:auto;padding:42px 24px}
h1{font-size:clamp(30px,5vw,54px);margin:0;letter-spacing:-.045em} h2{font-size:22px;margin:0 0 14px} p{line-height:1.45} header p{color:#415d71}
.stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px;margin:25px 0}.card,section{background:white;border:1px solid #d5e0e8;border-radius:12px;padding:20px}
strong.metric{display:block;margin-top:8px;font-size:26px} section{margin-top:16px;overflow:auto} .good{color:#14624b}.bad{color:#a02931}.skip{color:#536779}
summary{cursor:pointer}details div{padding:4px 14px}table{border-collapse:collapse;width:100%;font-size:14px} th,td{text-align:left;padding:8px;border-bottom:1px solid #e3eaf0} th{background:#eaf2f7;white-space:nowrap} td:last-child{white-space:nowrap} footer{margin-top:18px;color:#415d71}
</style><main><header><h1>ERPNext REST QA Lab</h1><p><b>${mode}</b> · ${esc(date)} · ${esc(reference)}</p></header>
<div class="stats"><div class="card">Statut<strong class="metric ${pass?'good':'bad'}">${status}</strong></div>
<div class="card">Requêtes exécutées<strong class="metric">${executed.length} / ${rows.length}</strong></div>
<div class="card">Réussies / Échecs / Non exécutées<strong class="metric">${["RÉUSSI","ÉCHEC","NON EXÉCUTÉ"].map(state=>rows.filter(r=>r.state===state).length).join(" / ")}</strong></div>
<div class="card">Médiane HTTP<strong class="metric">${median}</strong></div></div>
${[...new Set(rows.map(row=>row.category))].map(category=>`<section><b style="float:right;color:#14624b">${mode}</b><h2>${esc(category)}</h2><table><thead><tr><th>Scénario</th><th>Méthode</th><th>HTTP</th><th>Durée</th><th>Assertion</th></tr></thead><tbody>${rows.filter(row=>row.category===category).map(row=>`<tr><td><details><summary>${esc(row.name)}</summary>${row.checks.map(c=>'<div class="'+(c.pass?'good':'bad')+'">'+(c.pass?'✓ ':'✗ ')+esc(c.label)+'</div>').join('')}</details></td><td>${esc(row.method)}</td><td>${row.code ?? '—'}</td><td>${row.ms === null ? '—' : row.ms+' ms'}</td><td class="${row.state==='RÉUSSI'?'good':row.state==='ÉCHEC'?'bad':'skip'}">${row.state}</td></tr>`).join('')}</tbody></table></section>`).join('')}
<footer>Exécution ${esc(id)}. Les durées proviennent de requêtes séquentielles Newman.</footer></main></html>`;
  const junitFailures = rows.filter(row => row.state === 'ÉCHEC').length + Number(failures > 0);
  const junit = `<?xml version="1.0" encoding="UTF-8"?><testsuite name="ERPNext REST QA Lab" tests="${rows.length+1}" failures="${junitFailures}" skipped="${rows.length-executed.length}">${rows.map(row => `<testcase classname="${esc(row.category)}" name="${esc(row.name)}" time="${(row.ms ?? 0)/1000}">${row.state==='ÉCHEC'?'<failure message="Assertion ou requête échouée"/>':row.state==='NON EXÉCUTÉ'?'<skipped/>':''}</testcase>`).join('')}<testcase name="Exécution Newman">${failures?'<failure message="Exécution Newman interrompue ou en échec"/>':''}</testcase></testsuite>`;
  return { html,junit };
}

