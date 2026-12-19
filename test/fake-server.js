// Local stand-in for the NF API, following the public contract (v4.3). Never talks to production.
const http = require('node:http');

const KEY = `nfk_test_${'a'.repeat(8)}_${'b'.repeat(56)}`;
const DOCUMENT = Buffer.from('%PDF-1.4 fake evidence \u0000\u00ff\n%%EOF', 'latin1');

function start() {
	const log = [];
	const shipments = new Map();
	const server = http.createServer((req, res) => {
		const chunks = [];
		req.on('data', (c) => chunks.push(c));
		req.on('end', () => {
			const url = new URL(req.url, 'http://localhost');
			const body = chunks.length ? JSON.parse(Buffer.concat(chunks).toString()) : undefined;
			log.push({
				method: req.method,
				path: url.pathname,
				query: url.search,
				headers: req.headers,
				body,
			});
			const json = (status, data, headers = {}) => {
				res.writeHead(status, { 'Content-Type': 'application/json', ...headers });
				res.end(JSON.stringify(data));
			};
			const fail = (status, error, extra = {}, headers) =>
				json(status, { error, mensaje: `Message for ${error}`, ...extra }, headers);

			if (req.headers['x-api-key'] !== KEY) return fail(401, 'api_key_desconocida');
			const path = url.pathname.replace('/api/v1', '');

			if (req.method === 'POST' && path === '/presupuesto') {
				return json(200, { paginas: 1, creditos: { email: 1, sms: 1, postal: 6 } });
			}
			if (req.method === 'POST' && path === '/envios') {
				const ref = body.referencia_cliente;
				if (ref === 'limit') return fail(429, 'limite_superado', {}, { 'Retry-After': '17' });
				if (ref === 'invalid')
					return fail(422, 'validacion', { detalles: ['remitente.email es obligatorio'] });
				if (shipments.has(ref)) return json(200, { ...shipments.get(ref), duplicado: true });
				if (ref === 'broke') {
					shipments.set(ref, {
						error: 'saldo_insuficiente',
						mensaje: 'No hay creditos suficientes.',
					});
					return fail(402, 'saldo_insuficiente');
				}
				const accepted = {
					id: `API-${shipments.size + 1}`,
					referencia_cliente: ref,
					producto: body.producto,
					estado: 'aceptado',
				};
				shipments.set(ref, accepted);
				return json(202, accepted);
			}
			if (path === '/envios') {
				const found = shipments.get(url.searchParams.get('referencia_cliente'));
				return found ? json(200, found) : fail(404, 'no_encontrado');
			}
			const document = path.match(/^\/envios\/([^/]+)\/documentos\/([^/]+)$/);
			if (document) {
				if (document[2] === 'acta_final') return fail(404, 'documento_no_disponible');
				res.writeHead(200, { 'Content-Type': 'application/pdf' });
				return res.end(DOCUMENT);
			}
			const one = path.match(/^\/envios\/([^/]+)$/);
			const found = one && [...shipments.values()].find((s) => s.id === decodeURIComponent(one[1]));
			return found ? json(200, found) : fail(404, 'no_encontrado');
		});
	});
	return new Promise((resolve) =>
		server.listen(0, '127.0.0.1', () =>
			resolve({ server, log, url: `http://127.0.0.1:${server.address().port}/api/v1` }),
		),
	);
}

module.exports = { start, KEY, DOCUMENT };
