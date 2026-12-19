import { createHmac, timingSafeEqual } from 'crypto';
import type {
	IDataObject,
	IHookFunctions,
	INodeType,
	INodeTypeDescription,
	IWebhookFunctions,
	IWebhookResponseData,
} from 'n8n-workflow';
import { NodeConnectionTypes } from 'n8n-workflow';

const REMEMBERED_EVENTS = 1000;

/** True when `signature` is "sha256=<hex HMAC of the exact raw body>". */
function isValidSignature(rawBody: Buffer, signature: unknown, secret: string): boolean {
	if (typeof signature !== 'string' || !secret) return false;
	const expected = Buffer.from(
		'sha256=' + createHmac('sha256', secret).update(rawBody).digest('hex'),
	);
	const received = Buffer.from(signature.trim());
	return expected.length === received.length && timingSafeEqual(expected, received);
}

export class NotificacionesFehacientesTrigger implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Notificaciones Fehacientes Trigger',
		name: 'notificacionesFehacientesTrigger',
		icon: { light: 'file:../../icons/nf.svg', dark: 'file:../../icons/nf.dark.svg' },
		group: ['trigger'],
		version: 1,
		subtitle: '={{$parameter["events"].join(", ") || "all events"}}',
		description:
			'Starts the workflow on signed status webhooks of burofax, certified email and certified SMS',
		defaults: { name: 'Notificaciones Fehacientes Trigger' },
		inputs: [],
		outputs: [NodeConnectionTypes.Main],
		credentials: [{ name: 'notificacionesFehacientesApi', required: true }],
		webhooks: [
			{
				name: 'default',
				httpMethod: 'POST',
				responseMode: 'onReceived',
				// Without it n8n answers the literal text "firstEntryJson" instead of webhookResponse
				responseData: '',
				path: 'webhook',
			},
		],
		properties: [
			{
				displayName:
					'Send the Production URL of this node to Notificaciones Fehacientes (clientes@notificacionesfehacientes.es). They give you the signing secret for the credential and then enable the URL.',
				name: 'setupNotice',
				type: 'notice',
				default: '',
			},
			{
				displayName: 'Events',
				name: 'events',
				type: 'multiOptions',
				options: [
					{ name: 'Accepted', value: 'aceptado' },
					{ name: 'Cancelled (Postal)', value: 'anulado' },
					{ name: 'Delivered', value: 'entregado' },
					{ name: 'In Transit (Postal)', value: 'en_transito' },
					{ name: 'Not Delivered', value: 'no_entregado' },
					{ name: 'Opened', value: 'abierto' },
					{ name: 'Updated', value: 'actualizado' },
				],
				default: [],
				description: 'Events that start the workflow. Leave empty to receive all of them.',
			},
			{
				displayName: 'Skip Duplicate Events',
				name: 'skipDuplicates',
				type: 'boolean',
				required: true,
				default: true,
				description:
					'Whether to ignore an event ID that was already received, for example on a retry',
			},
		],
	};

	// Webhooks are registered by Notificaciones Fehacientes, not through the API
	webhookMethods = {
		default: {
			async checkExists(this: IHookFunctions): Promise<boolean> {
				return true;
			},
			async create(this: IHookFunctions): Promise<boolean> {
				return true;
			},
			async delete(this: IHookFunctions): Promise<boolean> {
				return true;
			},
		},
	};

	async webhook(this: IWebhookFunctions): Promise<IWebhookResponseData> {
		const request = this.getRequestObject();
		const response = this.getResponseObject();
		const headers = this.getHeaderData() as IDataObject;
		const { webhookSecret } = await this.getCredentials('notificacionesFehacientesApi');

		if (!request.rawBody) await request.readRawBody?.();
		const rawBody = request.rawBody;

		if (
			!rawBody ||
			!isValidSignature(rawBody, headers['x-nf-signature'], String(webhookSecret ?? ''))
		) {
			response.status(401).json({ error: 'invalid_signature' });
			return { noWebhookResponse: true };
		}

		let body: IDataObject;
		try {
			body = JSON.parse(rawBody.toString('utf8')) as IDataObject;
		} catch {
			response.status(400).json({ error: 'invalid_json' });
			return { noWebhookResponse: true };
		}

		const events = this.getNodeParameter('events', []) as string[];
		if (events.length && !events.includes(String(body.event))) {
			return { webhookResponse: { received: true } };
		}

		// The event ID is read from the signed body, not from the unsigned header
		if (this.getNodeParameter('skipDuplicates', true) && body.event_id) {
			const staticData = this.getWorkflowStaticData('node');
			const seen = (staticData.seen ?? []) as string[];
			const eventId = String(body.event_id);
			if (seen.includes(eventId)) return { webhookResponse: { received: true, duplicate: true } };
			staticData.seen = [...seen, eventId].slice(-REMEMBERED_EVENTS);
		}

		return {
			workflowData: [this.helpers.returnJsonArray(body)],
			webhookResponse: { received: true },
		};
	}
}
