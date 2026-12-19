// Runs the compiled node with a minimal n8n context. It is NOT a full n8n instance:
// the request helper below imitates httpRequestWithAuthentication over real HTTP.
const {
	NotificacionesFehacientes,
} = require('../dist/nodes/NotificacionesFehacientes/NotificacionesFehacientes.node.js');
const {
	NotificacionesFehacientesApi,
} = require('../dist/credentials/NotificacionesFehacientesApi.credentials.js');

const PDF = Buffer.from('%PDF-1.4 test input \u00e9\u00ff\n%%EOF', 'latin1');
const node = new NotificacionesFehacientes();
const credential = new NotificacionesFehacientesApi();

const render = (value, credentials) =>
	value.replace(/^=/, '').replace(/\{\{\$credentials\.(\w+)\}\}/g, (_, k) => credentials[k]);

async function httpRequest(credentials, options) {
	const url = new URL(options.url);
	for (const [k, v] of Object.entries(options.qs ?? {})) url.searchParams.set(k, v);
	const headers = { ...options.headers };
	for (const [k, v] of Object.entries(credential.authenticate.properties.headers)) {
		headers[k] = render(v, credentials);
	}
	if (options.body) headers['Content-Type'] = 'application/json';
	const r = await fetch(url, {
		method: options.method,
		headers,
		body: options.body ? JSON.stringify(options.body) : undefined,
	});
	const raw = Buffer.from(await r.arrayBuffer());
	const body = options.encoding === 'arraybuffer' ? raw : JSON.parse(raw.toString());
	return { statusCode: r.status, body, headers: Object.fromEntries(r.headers) };
}

/** Default value of each visible parameter, like n8n does for parameters left untouched. */
function defaults(params) {
	const out = {};
	for (const p of node.description.properties) {
		const show = p.displayOptions?.show ?? {};
		const visible = Object.entries(show).every(([k, v]) => v.includes(params[k]));
		if (visible) out[p.name] = p.default;
	}
	return out;
}

async function run(credentials, itemParams, { continueOnFail = false, input = PDF } = {}) {
	const list = Array.isArray(itemParams) ? itemParams : [itemParams];
	const context = {
		getInputData: () => list.map(() => ({ json: {} })),
		getNodeParameter(name, i, fallback) {
			const all = { ...defaults(list[i]), ...list[i] };
			if (name in all) return all[name];
			if (fallback !== undefined) return fallback;
			throw new Error(`Parameter not visible: ${name}`);
		},
		getCredentials: async () => credentials,
		getNode: () => ({ name: 'NF', type: 'nf', typeVersion: 1, parameters: {} }),
		continueOnFail: () => continueOnFail,
		helpers: {
			assertBinaryData(i, field) {
				if (field !== 'data') throw new Error(`No binary field '${field}'`);
				return { fileName: 'letter.pdf' };
			},
			getBinaryDataBuffer: async () => input,
			prepareBinaryData: async (buffer, fileName, mimeType) => ({ buffer, fileName, mimeType }),
			async httpRequestWithAuthentication(_name, options) {
				return httpRequest(credentials, options);
			},
		},
	};
	const [out] = await node.execute.call(context);
	return out;
}

module.exports = { run, httpRequest, render, PDF, node, credential };
