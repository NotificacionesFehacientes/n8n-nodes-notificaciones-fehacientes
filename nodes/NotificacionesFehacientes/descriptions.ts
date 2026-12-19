import type { INodeProperties } from 'n8n-workflow';

export const SEND_OPERATIONS = ['sendPostal', 'sendEmail', 'sendSms', 'sendTestimony'];
const WITH_RECIPIENT = ['sendPostal', 'sendEmail', 'sendSms'];

const show = (resource: string, operation: string[]) => ({
	show: { resource: [resource], operation },
});

const text = (
	displayName: string,
	name: string,
	operations: string[],
	extra: Partial<INodeProperties> = {},
): INodeProperties => ({
	displayName,
	name,
	type: 'string',
	default: '',
	displayOptions: show('shipment', operations),
	...extra,
});

export const properties: INodeProperties[] = [
	{
		displayName: 'Resource',
		name: 'resource',
		type: 'options',
		noDataExpression: true,
		options: [
			{ name: 'Document', value: 'document' },
			{ name: 'Quote', value: 'quote' },
			{ name: 'Shipment', value: 'shipment' },
		],
		default: 'shipment',
	},
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['shipment'] } },
		options: [
			{
				name: 'Get',
				value: 'get',
				action: 'Get a shipment',
				description: 'Retrieve status, dates and available documents by shipment ID',
			},
			{
				name: 'Get by Reference',
				value: 'getByReference',
				action: 'Get a shipment by reference',
				description: 'Retrieve a shipment using your own reference ID',
			},
			{
				name: 'Request Notarial Testimony',
				value: 'sendTestimony',
				action: 'Request a notarial testimony',
				description:
					'Ask a notary to issue a testimony of a PDF, usually the certificate of an earlier shipment. Uses credits.',
			},
			{
				name: 'Send Burofax (Postal Letter)',
				value: 'sendPostal',
				action: 'Send a burofax postal letter',
				description: 'Print and post a registered letter in Spain. Uses credits.',
			},
			{
				name: 'Send Certified Email',
				value: 'sendEmail',
				action: 'Send a certified email',
				description: 'Email a PDF and collect delivery evidence. Uses credits.',
			},
			{
				name: 'Send Certified SMS',
				value: 'sendSms',
				action: 'Send a certified SMS',
				description: 'Send a PDF by SMS and collect delivery evidence. Uses credits.',
			},
		],
		default: 'sendPostal',
	},
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['document'] } },
		options: [
			{
				name: 'Download',
				value: 'download',
				action: 'Download a document',
				description: 'Download the notified PDF or an evidence certificate',
			},
		],
		default: 'download',
	},
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['quote'] } },
		options: [
			{
				name: 'Calculate',
				value: 'calculate',
				action: 'Calculate the cost of a PDF',
				description: 'Count pages and get the credits per channel without sending anything',
			},
		],
		default: 'calculate',
	},

	// ---- Get / download ----
	{
		displayName: 'Shipment ID',
		name: 'shipmentId',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'e.g. API-1793801572845-108200',
		description: 'The ID returned when the shipment was sent',
		displayOptions: {
			show: { resource: ['shipment', 'document'], operation: ['get', 'download'] },
		},
	},
	text('Reference ID', 'lookupReference', ['getByReference'], {
		required: true,
		placeholder: 'e.g. invoice-2026-0042',
		description: 'The reference you gave when sending',
	}),
	{
		displayName: 'Document Type',
		name: 'documentType',
		type: 'options',
		options: [
			{ name: 'Delivery Certificate (Email, SMS)', value: 'acta_entrega' },
			{ name: 'Final Certificate (Postal)', value: 'acta_final' },
			{ name: 'Notarial Testimony', value: 'testimonio' },
			{ name: 'Notified Document', value: 'documento' },
			{ name: 'Opening Certificate (Email, SMS)', value: 'acta_apertura' },
			{ name: 'Posting Certificate (Postal)', value: 'acta_envio' },
		],
		default: 'acta_entrega',
		description: 'A document exists only once it has been generated',
		displayOptions: show('document', ['download']),
	},
	{
		displayName: 'Put Output File in Field',
		name: 'outputBinaryField',
		type: 'string',
		required: true,
		default: 'data',
		hint: 'The name of the output binary field to put the file in',
		displayOptions: show('document', ['download']),
	},

	// ---- PDF input ----
	{
		displayName: 'Input Binary Field',
		name: 'binaryField',
		type: 'string',
		required: true,
		default: 'data',
		hint: 'The name of the input binary field that contains the PDF',
		displayOptions: {
			show: { resource: ['shipment', 'quote'], operation: [...SEND_OPERATIONS, 'calculate'] },
		},
	},

	// ---- Send ----
	text('Reference ID', 'referenceId', SEND_OPERATIONS, {
		required: true,
		placeholder: 'e.g. invoice-2026-0042',
		description:
			'Your unique ID (max. 120 characters). Repeating it never sends or charges twice, so derive it from your data, not from the execution.',
	}),
	text('Sender Name', 'senderName', SEND_OPERATIONS, {
		description: "Full name of the sender. Fill in this or 'Sender Company Name'.",
	}),
	text('Sender Company Name', 'senderCompany', SEND_OPERATIONS),
	text('Sender Email', 'senderEmail', SEND_OPERATIONS, {
		required: true,
		placeholder: 'e.g. billing@example.com',
	}),
	text('Sender Address', 'senderAddress', ['sendPostal'], {
		required: true,
		placeholder: 'e.g. Calle Mayor 1',
	}),
	text('Sender Postal Code', 'senderPostalCode', ['sendPostal'], { required: true }),
	text('Sender City', 'senderCity', ['sendPostal'], { required: true }),
	text('Recipient Name', 'recipientName', WITH_RECIPIENT, {
		description:
			"Full name of a person. For postal letters fill in this or 'Recipient Company Name'.",
	}),
	text('Recipient Company Name', 'recipientCompany', WITH_RECIPIENT),
	text('Recipient Email', 'recipientEmail', ['sendEmail'], {
		required: true,
		placeholder: 'e.g. customer@example.com',
	}),
	text('Recipient Phone', 'recipientPhone', ['sendSms'], {
		required: true,
		placeholder: 'e.g. +34600000000',
		description: 'Mobile number in E.164 format',
	}),
	text('Recipient Street Name', 'recipientStreet', ['sendPostal'], {
		required: true,
		placeholder: 'e.g. Alcalá',
	}),
	text('Recipient Street Number', 'recipientNumber', ['sendPostal']),
	text('Recipient Floor / Door', 'recipientFloor', ['sendPostal']),
	text('Recipient Postal Code', 'recipientPostalCode', ['sendPostal'], { required: true }),
	text('Recipient City', 'recipientCity', ['sendPostal'], { required: true }),
	text('Recipient Province', 'recipientProvince', ['sendPostal']),
	{
		displayName: 'Additional Fields',
		name: 'additionalFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: show('shipment', SEND_OPERATIONS),
		options: [
			{
				displayName: 'File Name',
				name: 'fileName',
				type: 'string',
				default: '',
				description: 'Overrides the file name of the binary data',
			},
			{ displayName: 'Notes', name: 'notes', type: 'string', default: '' },
			{
				displayName: 'Recipient Country Code',
				name: 'recipientCountry',
				type: 'string',
				default: 'ES',
			},
			{
				displayName: 'Recipient Person Type',
				name: 'recipientPersonType',
				type: 'options',
				options: [
					{ name: 'Company', value: 'juridica' },
					{ name: 'Individual', value: 'fisica' },
				],
				default: 'fisica',
			},
			{
				displayName: 'Recipient Street Type',
				name: 'recipientStreetType',
				type: 'string',
				default: 'C',
				description: 'Spanish street type abbreviation, for example C (calle) or AV (avenida)',
			},
			{
				displayName: 'Recipient Tax ID (NIF)',
				name: 'recipientTaxId',
				type: 'string',
				default: '',
			},
			{
				displayName: 'Sender Person Type',
				name: 'senderPersonType',
				type: 'options',
				options: [
					{ name: 'Company', value: 'juridica' },
					{ name: 'Individual', value: 'fisica' },
				],
				default: 'fisica',
			},
			{ displayName: 'Sender Phone', name: 'senderPhone', type: 'string', default: '' },
			{ displayName: 'Sender Province', name: 'senderProvince', type: 'string', default: '' },
			{ displayName: 'Sender Tax ID (NIF)', name: 'senderTaxId', type: 'string', default: '' },
		],
	},
];
