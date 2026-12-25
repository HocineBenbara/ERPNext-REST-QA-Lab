import { writeFileSync } from 'node:fs';

const values = {
  baseUrl: 'http://localhost:8080', allowWrites: 'false', allowPosting: 'false',
  apiKey: '', apiSecret: '', expectedUser: '',
  readerKey: '', readerSecret: '', readerUser: '',
  customer: '', company: '', itemCode: '', sellingPriceList: '',
  warehouse: '', rate: '100', currency: 'CAD',
  authDeniedCodes: '[401,403]', validationCodes: '[400,417,422]'
};
const resource = (type, id) => '/api/resource/' + encodeURIComponent(type) + (id ? '/{{' + id + 'Url}}' : '');
const method = (name) => '/api/method/' + name;
const order = resource('Sales Order');
const orderDoc = resource('Sales Order', 'order');
const cancelDoc = resource('Sales Order', 'cancel');
const cleanupDoc = resource('Sales Order', 'cleanup');
const invoiceDoc = resource('Sales Invoice', 'invoice');
const ok = 'expectStatus([200,201]);';
const get = 'expectStatus([200]);';
const denied = "expectStatus(JSON.parse(pm.environment.get('authDeniedCodes')));";
const validation = "expectStatus(JSON.parse(pm.environment.get('validationCodes')));";
const doc = 'const d = response.data;';
const matchOrder = "pm.expect(d.customer).to.eql(v('customer')); pm.expect(d.items[0].item_code).to.eql(v('itemCode')); pm.expect(d.po_no).to.eql(v('reference'));";
const captureOrder = (prefix) => `const d = response.data; pm.expect(d.docstatus).to.eql(0); pm.expect(d.po_no).to.eql(v('reference') + '${{order:'',cleanup:'-DEL',cancel:'-CANCEL'}[prefix]}'); save('${prefix}',d.name);`;
const query = (params) => '?' + new URLSearchParams(params).toString();
const params = (filters, extra = {}) => query({fields: JSON.stringify(['name']), filters: JSON.stringify(filters), ...extra});
const exactRef = '?fields=%5B%22name%22%5D&filters={{rejectedFilter}}';
const who = method('frappe.auth.get_logged_user');
const submit = method('frappe.client.submit');
const cancel = method('frappe.client.cancel');
const mapper = method('erpnext.selling.doctype.sales_order.sales_order.make_sales_invoice');

function event(listen, source) {
  return { listen, script: { type: 'text/javascript', exec: source.trim().split('\n') } };
}

function request(name, verb, path, assertions, options = {}) {
  const header = [{ key: 'Accept', value: 'application/json' }];
  if (options.role !== 'guest') {
    header.push({ key: 'Authorization', value: options.role === 'reader' ? 'token {{readerKey}}:{{readerSecret}}' : 'token {{apiKey}}:{{apiSecret}}' });
  }
  if (options.body) header.push({ key: 'Content-Type', value: 'application/json' });
  return {
    name,
    protocolProfileBehavior: { disableCookies: true, followRedirects: false },
    request: {
      auth: { type: 'noauth' }, method: verb, url: '{{baseUrl}}' + path, header,
      ...(options.body ? { body: { mode: 'raw', raw: '{{payload}}', options: { raw: { language: 'json' } } } } : {})
    },
    event: [
      ...(options.pre || options.body ? [event('prerequest', [
        options.pre,
        options.body && "pm.variables.set('payload', JSON.stringify(" + options.body + "));"
      ].filter(Boolean).join('\n'))] : []),
      event('test', `
let response = {};
try { response = pm.response.json(); } catch {}

const v = (key) => pm.variables.get(key);
const save = (key, value) => {
  pm.expect(value).to.be.a('string').and.not.empty;
  pm.collectionVariables.set(key, value);
  pm.collectionVariables.set(key + 'Url', encodeURIComponent(value));
};
const expectStatus = (statuses) => pm.expect(pm.response.code).to.be.oneOf(statuses);
pm.test("Statut HTTP attendu", () => { ${assertions.split(';')[0]}; });
${assertions.includes(';') && assertions.slice(assertions.indexOf(';')+1).trim() ? 'pm.test("Contrôle métier | " + pm.info.requestName, () => {\n  ' + assertions.slice(assertions.indexOf(';')+1) + '\n});' : ''}
${options.checks || ""}
`)
    ]
  };
}

const reset = `
for (const key of ['order','cancel','cleanup','invoice','orderSnapshot','cancelSnapshot','invoicePayload','firstItem']) {
  pm.collectionVariables.unset(key);
  pm.collectionVariables.unset(key + 'Url');
}
pm.collectionVariables.set('reference', 'QA-' + pm.variables.replaceIn('{{$guid}}'));
`;
const buildOrder = `
function draft(suffix) {
  const today = new Date();
  const delivery = new Date(today.getTime() + 7 * 86400000);
  const env = (key) => pm.environment.get(key);
  const item = { item_code: env('itemCode'), qty: 1, rate: Number(env('rate')) };
  if (env('warehouse')) item.warehouse = env('warehouse');
  const data = {
    customer: env('customer'), company: env('company'), currency: env('currency'),
    transaction_date: today.toISOString().slice(0, 10),
    delivery_date: delivery.toISOString().slice(0, 10),
    po_no: pm.collectionVariables.get('reference') + suffix,
    items: [item]
  };
  if (env('sellingPriceList')) data.selling_price_list = env('sellingPriceList');
  return data;
}
`;

const listItems = (offset) => resource('Item') + params([['disabled', '=', 0]], {order_by: 'name asc', limit_start: offset, limit_page_length: 1});
const v = (key) => "pm.collectionVariables.get('" + key + "')";
const required = (key) => "if (!" + v(key) + ") throw new Error('Prérequis absent: " + key + "');";
const totals = (qty) => `
pm.test("Montant net et quantité", () => {
  const d = response.data;
  pm.expect(d.currency).to.eql(v("currency"));
  pm.expect(d.items).to.have.lengthOf(1);
  pm.expect(d.items[0].qty).to.eql(${qty});
  pm.expect(d.net_total).to.be.closeTo(Number(v("rate")) * ${qty}, 0.005);
});
pm.test("Taxes nulles et total TTC du jeu QA", () => {
  pm.expect(response.data.total_taxes_and_charges).to.eql(0);
  pm.expect(response.data.grand_total).to.eql(response.data.net_total);
});`;
const flows = [
  {name:'01 Authentification et permissions', item:[
    request('API-01 | Identifier le compte QA', 'GET', who, get + "pm.expect(response.message).to.eql(v('expectedUser'));", {pre:reset}),
    request('API-02 | Refuser la liste au compte invité', 'GET', order, denied, {role:'guest'}),
    request('SETUP | Identifier le compte en lecture seule', 'GET', who, get + "pm.expect(response.message).to.eql(v('readerUser')); pm.expect(response.message).not.to.eql(v('expectedUser'));", {role:'reader'}),
    request('SETUP | Confirmer le droit de lecture', 'GET', order + '?limit_page_length=1', get + 'pm.expect(response.data).to.be.an("array");', {role:'reader'}),
    request('API-03 | Refuser la création au compte en lecture seule', 'POST', order, denied, {role:'reader',pre:buildOrder,body:"draft('-READER')"}),
    request('CHECK | Aucune commande créée par le compte en lecture seule', 'GET', order + exactRef, get + 'pm.expect(response.data).to.have.lengthOf(0);', {pre:`pm.variables.set('rejectedFilter',encodeURIComponent(JSON.stringify([['po_no','=',${v('reference')} + '-READER']])));`})
  ]},
  {name:'02 Référentiels', item:[
    request('SETUP | Vérifier le client de test', 'GET', resource('Customer') + params([['name','=','{{customer}}']]).replace('%7B%7Bcustomer%7D%7D','{{customerUrl}}'), get + "pm.expect(response.data[0].name).to.eql(v('customer'));", {pre:"pm.variables.set('customerUrl', encodeURIComponent(JSON.stringify(pm.environment.get('customer')).slice(1,-1)));"}),
    request('API-14 | Filtrer les articles actifs', 'GET', resource('Item') + params([['disabled','=',0]], {fields: JSON.stringify(['name','disabled']), limit_page_length: 10}), get + 'pm.expect(response.data).to.have.length.above(0); response.data.forEach(row => pm.expect(Number(row.disabled)).to.eql(0));'),
    request('API-15a | Lire la première page', 'GET', listItems(0), get + "pm.expect(response.data).to.have.lengthOf(1); save('firstItem',response.data[0].name);"),
    request('API-15b | Lire la deuxième page', 'GET', listItems(1), get + "pm.expect(response.data).to.have.lengthOf(1); pm.expect(response.data[0].name).not.to.eql(v('firstItem'));", {pre:required('firstItem')})
  ]},
  {name:'03 Commandes et ventes', item:[
    request('API-04 | Créer une commande en brouillon', 'POST', order, ok + captureOrder('order') + matchOrder, {pre:required('reference')+buildOrder,body:"draft('')"}),
    request('API-05 | Relire la commande', 'GET', orderDoc, get + doc + matchOrder + 'pm.expect(d.docstatus).to.eql(0); pm.expect(d.items[0].qty).to.eql(1);', {pre:required('order')}),
    request('SETUP | Modifier la quantité', 'PUT', orderDoc, ok + 'pm.expect(response.data.docstatus).to.eql(0);', {pre:required('order'),body:"({ items: [{ ...JSON.parse(pm.collectionVariables.get('orderSnapshot')).items[0], qty: 2 }] })"}),
    request('API-06 | Vérifier la quantité enregistrée', 'GET', orderDoc, get + doc + matchOrder + 'pm.expect(d.items[0].qty).to.eql(2);', {pre:required('order')}),
    request('SETUP | Créer un brouillon à supprimer', 'POST', order, ok + captureOrder('cleanup'), {pre:required('reference')+buildOrder,body:"draft('-DEL')"}),
    request('API-07a | Supprimer le brouillon dédié', 'DELETE', cleanupDoc, 'expectStatus([200,202,204]);', {pre:required('cleanup')}),
    request('API-07b | Vérifier la suppression', 'GET', cleanupDoc, 'expectStatus([404]);', {pre:required('cleanup')}),
    request('SETUP | Soumettre la commande principale', 'POST', submit, ok + 'pm.expect(response.message.docstatus).to.eql(1);', {pre:required('order'),body:"({doc: JSON.parse(pm.collectionVariables.get('orderSnapshot'))})"}),
    request('API-08 | Confirmer la soumission', 'GET', orderDoc, get + doc + matchOrder + 'pm.expect(d.items[0].qty).to.eql(2); pm.expect(d.docstatus).to.eql(1);', {pre:required('order')}),
    request('SETUP | Préparer la facture à partir de la commande', 'POST', mapper, ok + "pm.expect(response.message.items[0].sales_order).to.eql(v('order')); pm.collectionVariables.set('invoicePayload',JSON.stringify(response.message));", {pre:required('order'),body:"({source_name: " + v('order') + "})"}),
    request('SETUP | Enregistrer la facture en brouillon', 'POST', resource('Sales Invoice'), ok + "save('invoice',response.data.name);", {pre:required('invoicePayload'),body:"JSON.parse(" + v('invoicePayload') + ")"}),
    request('API-09 | Vérifier la facture et sa commande source', 'GET', invoiceDoc, get + doc + "pm.expect(d.docstatus).to.eql(0); pm.expect(d.customer).to.eql(v('customer')); pm.expect(d.items).to.have.lengthOf(1); pm.expect(d.items[0].item_code).to.eql(v('itemCode')); pm.expect(d.items[0].so_detail).to.eql(JSON.parse(v('orderSnapshot')).items[0].name); pm.expect(d.items[0].sales_order).to.eql(v('order')); pm.expect(d.items[0].qty).to.eql(2);", {pre:required('invoice')}),
    request('SETUP | Créer une commande à annuler', 'POST', order, ok + captureOrder('cancel') + "pm.collectionVariables.set('cancelSnapshot',JSON.stringify(d));", {pre:required('reference')+buildOrder,body:"draft('-CANCEL')"}),
    request('SETUP | Soumettre la commande à annuler', 'POST', submit, ok + 'pm.expect(response.message.docstatus).to.eql(1);', {pre:required('cancelSnapshot'),body:"({doc: JSON.parse(" + v('cancelSnapshot') + ")})"}),
    request('SETUP | Annuler la commande dédiée', 'POST', cancel, ok + 'pm.expect(response.message.docstatus).to.eql(2);', {pre:required('cancel'),body:"({doctype:'Sales Order',name:" + v('cancel') + "})"}),
    request('API-10 | Confirmer l’annulation', 'GET', cancelDoc, get + doc + "pm.expect(d.po_no).to.eql(v('reference')+'-CANCEL'); pm.expect(d.docstatus).to.eql(2);", {pre:required('cancel')})
  ]},
  {name:'04 Validations et erreurs', item:[
    request('API-11 | Rejeter une commande sans client', 'POST', order, validation, {checks:`pm.test("Champ client obligatoire", () => {
  pm.expect(response.exc_type).to.eql("MandatoryError");
  pm.expect(response.exception).to.match(/: customer$/i);
});`,pre:required('reference')+buildOrder,body:"({...draft('-NOCLIENT'), customer: null})"}),
    request('API-12 | Rejeter une quantité nulle', 'POST', order, validation, {checks:`pm.test("Quantité zéro interdite", () => {
  pm.expect(response.exc_type).to.eql("InvalidQtyError");
  pm.expect(response.exception).to.include("cannot be zero");
});`,pre:required('reference')+buildOrder,body:"({...draft('-QTY'),items:[{...draft('-QTY').items[0],qty:0}]})"}),
    request('CHECK | Vérifier l’absence des deux commandes rejetées', 'GET', order + exactRef, get + 'pm.expect(response.data).to.have.lengthOf(0);', {pre:`pm.variables.set('rejectedFilter',encodeURIComponent(JSON.stringify([['po_no','in',[${v('reference')} + '-NOCLIENT',${v('reference')} + '-QTY']]])));`}),
    request('API-13 | Obtenir 404 pour une commande inexistante', 'GET', order + '/{{reference}}-ABSENT', 'expectStatus([404]);', {pre:required('reference')})
  ]}
];

for (const item of flows[2].item) {
  const code = item.event.at(-1).script.exec;
  if (item.name.startsWith('API-05')) code.splice(code.lastIndexOf('});'),0,"  pm.collectionVariables.set('orderSnapshot',JSON.stringify(d));");
  if (item.name.startsWith('API-06')) code.splice(code.lastIndexOf('});'),0,"  pm.collectionVariables.set('orderSnapshot',JSON.stringify(d));");
  if (/^API-0[5689]/.test(item.name)) code.push(...totals(item.name.startsWith('API-05') ? 1 : 2).split('\n'));
}

// Arrêt de sécurité pour les prérequis. Les validations négatives restent indépendantes.
for (const [index,folder] of flows.entries()) {
  for (const item of folder.item) {
    const code = item.event.at(-1).script.exec;
    if (index < 3) {
      const next = index === 2 ? JSON.stringify(flows[3].item[0].name) : 'null';
      code.unshift("let failed = false;","const check = (name, fn) => pm.test(name, () => { try { fn(); } catch (err) { failed = true; throw err; } });");
      for (let i=2;i<code.length;i++) code[i]=code[i].replaceAll('pm.test(', 'check(');
      code.push("if (failed) pm.execution.setNextRequest(" + next + ");");
    }
  }
}
const collection = {
  info: { name:'ERPNext REST QA Lab', description:'API-01 à API-15. Exécuter la collection entière sur une instance QA dédiée.', schema:'https://schema.getpostman.com/json/collection/v2.1.0/collection.json' },
  event: [event('prerequest',`
if (pm.environment.get('allowWrites') !== 'true') {
  pm.execution.skipRequest();
}
const base = pm.environment.get('baseUrl') || '';
if (!/^https?:\\/\\/[^/?#\\s]+(?::[0-9]+)?$/.test(base)) {
  throw new Error('baseUrl doit être une origine HTTP(S) sans slash final');
}
`)],
  item: flows
};
writeFileSync('postman/ERPNext-REST-QA.postman_collection.json', JSON.stringify(collection,null,2)+'\n');
writeFileSync('postman/ERPNext-QA.postman_environment.json', JSON.stringify({
  name:'ERPNext QA', values: Object.entries(values).map(([key,value]) => ({
    key,value,enabled:true,type:/Key|Secret/.test(key)?'secret':'default'
  })), _postman_variable_scope:'environment'
},null,2)+'\n');

// Suite comptable isolée. Chaque soumission porte sur une facture neuve.
const billing = structuredClone(collection);
billing.info.name = 'ERPNext QA | Facturation partielle et double facturation';
billing.info.description = 'Comptabilise deux factures sur QA Lab. Exige allowPosting=true.';
billing.event[0].script.exec.unshift("if (pm.environment.get('allowPosting') !== 'true' || pm.environment.get('company') !== 'QA Lab') pm.execution.skipRequest();");
const sales = billing.item[2].item;
const basis = [billing.item[0].item[0],...sales.slice(0,4),sales[7],sales[8],sales[9]];
for (const item of basis) {
  const script = item.event.at(-1).script.exec;
  script[script.length-1] = 'if (failed) pm.execution.setNextRequest(null);';
}
const posting = `(() => {
  const inv = JSON.parse(pm.collectionVariables.get('invoicePayload'));
  inv.items[0].qty = 1;
  inv.__islocal = 1;
  inv.po_no = pm.collectionVariables.get('reference');
  return {doc:inv};
})()`;
const bill = (label) => request(label, 'POST', submit, ok +
  "const d=response.message; pm.expect(d.docstatus).to.eql(1); pm.expect(d.grand_total).to.eql(Number(v('rate'))); pm.expect(d.items[0].sales_order).to.eql(v('order')); pm.expect(d.items[0].qty).to.eql(1); save('invoice',d.name);",
  {pre:required('invoicePayload'),body:posting});
const balance = (label, percent) => request(label, 'GET', orderDoc, get + doc + matchOrder +
  "pm.expect(d.docstatus).to.eql(1); pm.expect(d.per_billed).to.eql(" + percent + "); pm.expect(d.items[0].billed_amt).to.eql(Number(v('rate'))*" + percent/50 + ");", {pre:required('order')});
const extra = [
  bill('B01 | Facturer une unité sur deux'),
  balance('B02 | Relire la commande facturée à 50 %',50),
  bill('B03 | Comptabiliser la seconde unité'),
  balance('B04 | Vérifier le solde à 100 %',100),
  request('B05 | Refuser une troisième unité','POST',submit,"expectStatus([417]); pm.expect(response.exc_type).to.eql('OverAllowanceError');",{pre:required('invoicePayload'),body:posting}),
  balance('B06 | Confirmer le montant après le refus',100),
  request('B07 | Vérifier les deux seules factures enregistrées','GET',resource('Sales Invoice')+exactRef,
    get+"pm.expect(response.data).to.have.lengthOf(2); pm.expect(new Set(response.data.map(d=>d.name)).size).to.eql(2);",
    {pre:"pm.variables.set('rejectedFilter',encodeURIComponent(JSON.stringify([['po_no','=',pm.collectionVariables.get('reference')]])));"})
];
billing.item=[{name:'01 Commande dédiée',item:basis},{name:'02 Facturation partielle et contrôle du dépassement',item:extra}];
writeFileSync('postman/ERPNext-Billing.postman_collection.json', JSON.stringify(billing,null,2)+'\n');

