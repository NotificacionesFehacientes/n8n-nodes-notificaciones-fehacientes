import type {
	IAuthenticateGeneric,
	Icon,
	ICredentialTestRequest,
	ICredentialType,
	INodeProperties,
} from 'n8n-workflow';

// Smallest valid one-page PDF. The credential test sends it to the quote endpoint,
// which only counts pages: nothing is stored, sent or charged.
const TEST_PDF_BASE64 =
	'JVBERi0xLjQKMSAwIG9iajw8L1R5cGUvQ2F0YWxvZy9QYWdlcyAyIDAgUj4+ZW5kb2JqCjIgMCBvYmo8PC9UeXBlL1BhZ2VzL0tpZHNbMyAwIFJdL0NvdW50IDE+PmVuZG9iagozIDAgb2JqPDwvVHlwZS9QYWdlL1BhcmVudCAyIDAgUi9NZWRpYUJveFswIDAgNTk1IDg0Ml0+PmVuZG9iagp4cmVmCjAgNAowMDAwMDAwMDAwIDY1NTM1IGYgCjAwMDAwMDAwMDkgMDAwMDAgbiAKMDAwMDAwMDA1MiAwMDAwMCBuIAowMDAwMDAwMTAxIDAwMDAwIG4gCnRyYWlsZXI8PC9TaXplIDQvUm9vdCAxIDAgUj4+CnN0YXJ0eHJlZgoxNjQKJSVFT0YK';

export class NotificacionesFehacientesApi implements ICredentialType {
	name = 'notificacionesFehacientesApi';

	displayName = 'Notificaciones Fehacientes API';

	icon: Icon = { light: 'file:../icons/nf.svg', dark: 'file:../icons/nf.dark.svg' };

	documentationUrl =
		'https://github.com/NotificacionesFehacientes/n8n-nodes-notificaciones-fehacientes#credentials';

	properties: INodeProperties[] = [
		{
			displayName: 'API Key',
			name: 'apiKey',
			type: 'string',
			typeOptions: { password: true },
			default: '',
			required: true,
			placeholder: 'e.g. nfk_live_xxxxxxxx_xxxxxxxx',
			description: 'Sent in the X-API-Key header',
		},
		{
			displayName: 'Webhook Signing Secret',
			name: 'webhookSecret',
			type: 'string',
			typeOptions: { password: true },
			default: '',
			description:
				'Only needed by the trigger node. Notificaciones Fehacientes gives it to you when you register your webhook URL.',
		},
		{
			displayName: 'Base URL',
			name: 'baseUrl',
			type: 'string',
			default: 'https://app.notificacionesfehacientes.es/api/v1',
			description: 'Change it only to point to a mock server for testing',
		},
	];

	authenticate: IAuthenticateGeneric = {
		type: 'generic',
		properties: {
			headers: {
				'X-API-Key': '={{$credentials.apiKey}}',
			},
		},
	};

	test: ICredentialTestRequest = {
		request: {
			baseURL: '={{$credentials.baseUrl}}',
			url: '/presupuesto',
			method: 'POST',
			body: { documento: { base64: TEST_PDF_BASE64 } },
		},
	};
}
