import { createServer } from 'node:http';

export const demoValues = {
  allowWrites: 'true', apiKey: 'demo', apiSecret: 'demo', expectedUser: 'qa@example.test',
  readerKey: 'reader', readerSecret: 'demo', readerUser: 'reader@example.test',
  customer: 'Client Démo', company: 'ERPNext Démo', itemCode: 'SERVICE-01', currency: 'CAD'
};

function price(d) {
  const net_total = d.items.reduce((sum,i)=>sum+i.rate*i.qty,0);
  return Object.assign(d,{net_total,grand_total:net_total,total_taxes_and_charges:0});
}
export async function startMock() {
  const orders = new Map();
  const invoices = new Map();
  let sequence = 0;
  const server = createServer(async (req, res) => {
    const reply = (code, payload) => {
      res.writeHead(code, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(payload));
    };
    const error = (code, message) => reply(code, { exc_type: message });
    try {
      const auth = req.headers.authorization;
      const user = { 'token demo:demo': demoValues.expectedUser, 'token reader:demo': demoValues.readerUser }[auth];
      if (!user) return error(403, 'AuthenticationError');
      if (user === demoValues.readerUser && req.method !== 'GET') return error(403, 'PermissionError');
      const url = new URL(req.url, 'http://localhost');
      const [api, group, entity, id] = url.pathname.split('/').slice(1).map(decodeURIComponent);
      let raw = '';
      for await (const chunk of req) raw += chunk;
      const body = raw ? JSON.parse(raw) : {};
      if (api !== 'api') return error(404, 'DoesNotExistError');
      if (group === 'method') {
        if (entity === 'frappe.auth.get_logged_user') return reply(200, { message: user });
        const order = orders.get(body.doc?.name || body.name || body.source_name);
        if (!order) return error(404, 'DoesNotExistError');
        if (entity === 'frappe.client.submit' && order.docstatus === 0) order.docstatus = 1;
        else if (entity === 'frappe.client.cancel' && order.docstatus === 1 && ![...invoices.values()].some(i => i.items[0].sales_order === order.name)) order.docstatus = 2;
        else if (entity.endsWith('.make_sales_invoice') && order.docstatus === 1) {
          return reply(200, { message: { currency: order.currency, customer: order.customer, company: order.company, items: order.items.map(({name, ...row}) => ({...row, sales_order: order.name, so_detail: name})) } });
        } else return error(417, 'ValidationError');
        return reply(200, { message: order });
      }

      if (group !== 'resource') return error(404, 'DoesNotExistError');
      const rows = {
        Customer: [{ name: demoValues.customer }],
        Item: [{ name: 'SERVICE-01', disabled: 0 }, { name: 'SERVICE-02', disabled: 0 }, { name: 'SERVICE-03', disabled: 1 }],
        'Sales Order': [...orders.values()],
        'Sales Invoice': [...invoices.values()]
      }[entity];
      if (!rows) return error(404, 'DoesNotExistError');
      const table = entity === 'Sales Order' ? orders : invoices;
      const existing = rows.find(row => row.name === id);
      if (req.method === 'GET' && id) return existing ? reply(200, { data: existing }) : error(404, 'DoesNotExistError');
      if (req.method === 'GET') {
        const filters = JSON.parse(url.searchParams.get('filters') || '[]');
        const fields = JSON.parse(url.searchParams.get('fields') || '["name"]');
        const start = Number(url.searchParams.get('limit_start') || 0);
        const length = Number(url.searchParams.get('limit_page_length') || 20);
        const filtered = rows.filter(row => filters.every(([key, op, value]) => op === 'in' ? value.includes(row[key]) : row[key] === value));
        return reply(200, { data: filtered.slice(start, start + length).map(row => Object.fromEntries(fields.map(key => [key, row[key]]))) });
      }
      if (req.method === 'POST' && (entity === 'Sales Order' || entity === 'Sales Invoice')) {
        if (!body.customer) return reply(417,{exc_type:'MandatoryError',exception:'Sales Order: customer'});
        if (body.items?.some(i=>i.qty===0)) return reply(417,{exc_type:'InvalidQtyError',exception:'Quantity cannot be zero'});
        if (!body.items?.length || body.items.some(item => item.qty <= 0)) return error(417, 'ValidationError');
        const name = (entity === 'Sales Order' ? 'SO-' : 'INV-') + String(++sequence).padStart(4,'0');
        const data = {...body, name, doctype: entity, docstatus: 0, items: body.items.map((item,index) => ({...item, name: name + '-L' + (index+1)}))};
        table.set(name, price(data));
        return reply(200, { data });
      }
      if (!existing) return error(404, 'DoesNotExistError');
      if (existing.docstatus !== 0) return error(417, 'ValidationError');
      if (req.method === 'PUT') return reply(200, { data: price(Object.assign(existing, body, { name: id })) });
      if (req.method === 'DELETE') {
        table.delete(id);
        return reply(202, { message: 'ok' });
      }
      return error(405, 'MethodNotAllowed');
    } catch {
      return error(400, 'BadRequest');
    }
  });
  await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve));
  return { baseUrl: 'http://127.0.0.1:' + server.address().port, close: () => new Promise(resolve => server.close(resolve)) };
}
