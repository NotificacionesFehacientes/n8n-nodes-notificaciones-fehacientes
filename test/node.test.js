const test = require('node:test');
const assert = require('node:assert/strict');
const { start, KEY, DOCUMENT } = require('./fake-server');
const { run, httpRequest, render, PDF, credential } = require('./harness');

let api;
let cred;
test.before(async () => {
	api = await start();
	cred = { apiKey: KEY, baseUrl: api.url + '/' };
});
test.after(() => api.server.close());
const last = () => api.log.at(-1);

const sender = { senderName: 'Sample Sender', senderEmail: 'sender@example.com' };
const send = (operation, referenceId, extra = {}) => ({
	resource: 'shipment',
	operation,
	referenceId,
	...sender,
	...extra,
});
const postal = {
	senderAddress: 'Calle Mayor 1',
	senderPostalCode: '28001',
	senderCity: 'Madrid',
	recipientName: 'Sample Recipient',
	recipientStreet: 'Alcala',
	recipientNumber: '10',
	recipientPostalCode: '28014',
	recipientCity: 'Madrid',
};

test('send burofax: body follows the contract and the PDF is intact', async () => {
	const [out] = await run(cred, send('sendPostal', 'p-1', postal));
	const { body, headers, path } = last();
	assert.equal(path, '/api/v1/envios');
	assert.equal(headers['x-api-key'], KEY);
	assert.equal(body.producto, 'postal');
	assert.equal(body.documento.nombre, 'letter.pdf');
	assert.deepEqual(Buffer.from(body.documento.base64, 'base64'), PDF);
	assert.equal(body.remitente.cp, '28001');
	assert.equal(body.destinatario.direccion.via, 'Alcala');
	assert.equal(body.destinatario.direccion.tipo_via, 'C');
	assert.equal(body.destinatario.direccion.pais, 'ES');
	assert.equal(out.json.estado, 'aceptado');
	assert.equal(out.json.duplicado, false);
});

test('send email, SMS and testimony', async () => {
	await run(cred, send('sendEmail', 'e-1', { recipientEmail: 'to@example.com' }));
	assert.equal(last().body.producto, 'email');
	assert.equal(last().body.destinatario.email, 'to@example.com');
	await run(cred, send('sendSms', 's-1', { recipientPhone: '+34 600-000-000' }));
	assert.equal(last().body.destinatario.telefono, '+34600000000');
	await run(cred, send('sendTestimony', 't-1'));
	assert.equal(last().body.producto, 'testimonio');
	assert.equal(last().body.destinatario, undefined);
});

test('a repeated reference is flagged as duplicate', async () => {
	const [out] = await run(cred, send('sendEmail', 'e-1', { recipientEmail: 'to@example.com' }));
	assert.equal(out.json.duplicado, true);
});

test('402, then the same reference again, both fail loudly', async () => {
	const params = send('sendEmail', 'broke', { recipientEmail: 'to@example.com' });
	await assert.rejects(run(cred, params), (e) => {
		assert.equal(e.message, 'Message for saldo_insuficiente');
		assert.match(e.description, /same 'Reference ID'/);
		return true;
	});
	await assert.rejects(run(cred, params), /Nothing was sent/);
});

test('422 shows details, 429 shows Retry-After, 401 points to the credential', async () => {
	const email = { recipientEmail: 'to@example.com' };
	await assert.rejects(run(cred, send('sendEmail', 'invalid', email)), (e) =>
		/remitente\.email es obligatorio/.test(e.description),
	);
	await assert.rejects(run(cred, send('sendEmail', 'limit', email)), (e) =>
		/Wait 17 seconds/.test(e.description),
	);
	await assert.rejects(
		run({ ...cred, apiKey: 'wrong' }, send('sendEmail', 'x', email)),
		(e) => e.httpCode === '401' && /API Key/.test(e.description),
	);
});

test('a non-PDF input never reaches the API', async () => {
	const before = api.log.length;
	await assert.rejects(
		run(cred, send('sendPostal', 'bad', postal), { input: Buffer.from('hello') }),
		/is not a PDF/,
	);
	const big = Buffer.concat([Buffer.from('%PDF-'), Buffer.alloc(8 * 1024 * 1024)]);
	await assert.rejects(run(cred, send('sendPostal', 'big', postal), { input: big }), /7 MB/);
	assert.equal(api.log.length, before);
});

test('get by ID and by reference', async () => {
	const [byRef] = await run(cred, {
		resource: 'shipment',
		operation: 'getByReference',
		lookupReference: 'p-1',
	});
	assert.equal(last().query, '?referencia_cliente=p-1');
	const [byId] = await run(cred, {
		resource: 'shipment',
		operation: 'get',
		shipmentId: byRef.json.id,
	});
	assert.equal(byId.json.referencia_cliente, 'p-1');
});

test('download returns the exact bytes as binary', async () => {
	const [out] = await run(cred, {
		resource: 'document',
		operation: 'download',
		shipmentId: 'API-1',
	});
	assert.deepEqual(out.binary.data.buffer, DOCUMENT);
	assert.equal(out.binary.data.fileName, 'API-1-acta_entrega.pdf');
	assert.equal(out.binary.data.mimeType, 'application/pdf');
});

test('download error keeps the API message, and continueOnFail keeps item pairing', async () => {
	const params = { resource: 'document', operation: 'download', shipmentId: 'API-1' };
	const out = await run(cred, [{ ...params, documentType: 'acta_final' }, params], {
		continueOnFail: true,
	});
	assert.equal(out[0].json.error, 'Message for documento_no_disponible');
	assert.deepEqual(out[0].pairedItem, { item: 0 });
	assert.deepEqual(out[1].pairedItem, { item: 1 });
	assert.ok(out[1].binary);
});

test('quote', async () => {
	const [out] = await run(cred, { resource: 'quote', operation: 'calculate' });
	assert.equal(last().path, '/api/v1/presupuesto');
	assert.equal(out.json.creditos.postal, 6);
});

test('credential test only calls the quote endpoint', async () => {
	const { request } = credential.test;
	const call = (credentials) =>
		httpRequest(credentials, {
			...request,
			url: render(request.baseURL, credentials).replace(/\/$/, '') + request.url,
		});
	const before = api.log.length;
	assert.equal((await call(cred)).statusCode, 200);
	assert.equal((await call({ ...cred, apiKey: 'wrong' })).statusCode, 401);
	assert.deepEqual(
		api.log.slice(before).map((r) => r.path),
		['/api/v1/presupuesto', '/api/v1/presupuesto'],
	);
});
