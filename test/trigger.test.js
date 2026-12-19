// The trigger is served by a real HTTP server, so the signature is checked over real raw bytes.
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { createHmac } = require('node:crypto');
const {
	NotificacionesFehacientesTrigger,
} = require('../dist/nodes/NotificacionesFehacientesTrigger/NotificacionesFehacientesTrigger.node.js');

const node = new NotificacionesFehacientesTrigger();
const SECRET = 'test-secret';
const staticData = {};
const config = { secret: SECRET, events: [], skipDuplicates: true };
const started = [];
let server;
let url;

test.before(async () => {
	server = http.createServer(async (req, res) => {
		const response = {
			status(code) {
				res.statusCode = code;
				return this;
			},
			json(data) {
				res.end(JSON.stringify(data));
			},
		};
		// Like n8n: the raw body is read on demand
		req.readRawBody = async () => {
			const chunks = [];
			for await (const c of req) chunks.push(c);
			req.rawBody = Buffer.concat(chunks);
		};
		const result = await node.webhook.call({
			getRequestObject: () => req,
			getResponseObject: () => response,
			getHeaderData: () => req.headers,
			getCredentials: async () => ({ webhookSecret: config.secret }),
			getNodeParameter: (name) => config[name],
			getWorkflowStaticData: () => staticData,
			helpers: { returnJsonArray: (d) => [{ json: d }] },
		});
		if (result.workflowData) started.push(result.workflowData[0][0].json);
		if (!result.noWebhookResponse) res.end(JSON.stringify(result.webhookResponse ?? {}));
	});
	await new Promise((r) => server.listen(0, '127.0.0.1', r));
	url = `http://127.0.0.1:${server.address().port}/`;
});
test.after(() => server.close());

const sign = (body, secret = SECRET) =>
	'sha256=' + createHmac('sha256', secret).update(body).digest('hex');
const post = (body, signature) =>
	fetch(url, {
		method: 'POST',
		headers: {
			'Content-Type': 'application/json',
			...(signature ? { 'X-NF-Signature': signature } : {}),
		},
		body,
	});
// Unusual spacing and accents: re-serialising the JSON would break the signature
const event = (id, name = 'entregado') =>
	`{ "event":"${name}",  "event_id": "${id}", "referencia_cliente": "facturación-1" }`;

test('a valid signature starts the workflow', async () => {
	const body = event('1');
	const response = await post(body, sign(body));
	assert.equal(response.status, 200);
	// n8n 2.x answers the literal "firstEntryJson" unless the node sets webhookResponse
	assert.deepEqual(await response.json(), { received: true });
	assert.equal(started.at(-1).referencia_cliente, 'facturación-1');
});

test('missing, wrong or tampered signatures get 401', async () => {
	const before = started.length;
	const body = event('2');
	assert.equal((await post(body)).status, 401);
	assert.equal((await post(body, sign(body, 'other'))).status, 401);
	assert.equal((await post(body, 'sha256=00')).status, 401);
	assert.equal((await post(body + ' ', sign(body))).status, 401);
	assert.equal(started.length, before);
});

test('without a secret everything is rejected', async () => {
	config.secret = '';
	const body = event('3');
	assert.equal((await post(body, sign(body, ''))).status, 401);
	config.secret = SECRET;
});

test('duplicates and unselected events are acknowledged but ignored', async () => {
	const before = started.length;
	const repeated = event('1');
	assert.equal((await post(repeated, sign(repeated))).status, 200);
	config.events = ['abierto'];
	const other = event('4');
	assert.equal((await post(other, sign(other))).status, 200);
	assert.equal(started.length, before);
	const opened = event('5', 'abierto');
	await post(opened, sign(opened));
	assert.equal(started.length, before + 1);
	config.events = [];
});

test('signed but invalid JSON gets 400', async () => {
	assert.equal((await post('nope', sign('nope'))).status, 400);
});
