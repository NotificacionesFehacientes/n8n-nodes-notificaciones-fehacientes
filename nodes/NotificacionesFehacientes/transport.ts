import type {
	IDataObject,
	IExecuteFunctions,
	IHttpRequestMethods,
	IHttpRequestOptions,
	JsonObject,
} from 'n8n-workflow';
import { NodeApiError } from 'n8n-workflow';

const CREDENTIAL = 'notificacionesFehacientesApi';

interface FullResponse {
	statusCode: number;
	body: unknown;
	headers: IDataObject;
}

/** Turns an error body (object, string or Buffer) into an object. */
function errorBody(body: unknown): IDataObject {
	if (Buffer.isBuffer(body) || typeof body === 'string') {
		try {
			return JSON.parse(body.toString()) as IDataObject;
		} catch {
			return {};
		}
	}
	return body && typeof body === 'object' ? (body as IDataObject) : {};
}

function hint(status: number, code: string, retryAfter: string): string {
	if (status === 401 || status === 403) return "Check the 'API Key' in the credential.";
	if (status === 402) {
		return "Top up credits in the Notificaciones Fehacientes portal, then run again with the same 'Reference ID'. If you already resent it under another ID, do not reuse this one.";
	}
	if (status === 429) {
		return `The limit is 120 requests per minute per key. Wait ${retryAfter || 'a few'} seconds and retry.`;
	}
	if (status >= 500) {
		return "It is safe to retry with the same 'Reference ID': it is never charged twice.";
	}
	return '';
}

export async function nfRequest(
	this: IExecuteFunctions,
	itemIndex: number,
	method: IHttpRequestMethods,
	path: string,
	options: { body?: IDataObject; qs?: IDataObject; binary?: boolean } = {},
): Promise<unknown> {
	const credentials = await this.getCredentials(CREDENTIAL, itemIndex);
	const baseUrl = String(credentials.baseUrl || 'https://app.notificacionesfehacientes.es/api/v1');

	const request: IHttpRequestOptions = {
		method,
		url: baseUrl.replace(/\/+$/, '') + path,
		qs: options.qs,
		body: options.body,
		headers: { Accept: options.binary ? 'application/pdf' : 'application/json' },
		json: !options.binary,
		encoding: options.binary ? 'arraybuffer' : undefined,
		returnFullResponse: true,
		ignoreHttpStatusErrors: true,
		timeout: 60000,
	};

	const response = (await this.helpers.httpRequestWithAuthentication.call(
		this,
		CREDENTIAL,
		request,
	)) as FullResponse;

	if (response.statusCode >= 200 && response.statusCode < 300) return response.body;

	const data = errorBody(response.body);
	const code = String(data.error ?? `http_${response.statusCode}`);
	const details = Array.isArray(data.detalles) ? data.detalles.join('; ') : '';
	const retryAfter = String(response.headers?.['retry-after'] ?? '');
	const error = new NodeApiError(this.getNode(), { ...data, error: code } as JsonObject, {
		itemIndex,
		httpCode: String(response.statusCode),
	});
	// Set after construction so n8n does not replace the API text with a generic one
	error.message = String(data.mensaje ?? `The API answered with HTTP ${response.statusCode}`);
	error.description = [code, details, hint(response.statusCode, code, retryAfter)]
		.filter(Boolean)
		.join(' · ');
	throw error;
}
