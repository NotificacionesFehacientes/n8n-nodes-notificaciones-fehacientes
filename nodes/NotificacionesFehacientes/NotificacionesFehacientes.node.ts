import type {
	IDataObject,
	IExecuteFunctions,
	INodeExecutionData,
	INodeType,
	INodeTypeDescription,
} from 'n8n-workflow';
import { NodeApiError, NodeConnectionTypes, NodeOperationError } from 'n8n-workflow';
import { properties, SEND_OPERATIONS } from './descriptions';
import { nfRequest } from './transport';

const PRODUCTS: Record<string, string> = {
	sendPostal: 'postal',
	sendEmail: 'email',
	sendSms: 'sms',
	sendTestimony: 'testimonio',
};

const MEGABYTE = 1024 * 1024;

async function readPdf(this: IExecuteFunctions, i: number, maxBytes: number) {
	const field = this.getNodeParameter('binaryField', i) as string;
	const binary = this.helpers.assertBinaryData(i, field);
	const buffer = await this.helpers.getBinaryDataBuffer(i, field);

	if (buffer.subarray(0, 5).toString('latin1') !== '%PDF-') {
		throw new NodeOperationError(
			this.getNode(),
			`The file in 'Input Binary Field' is not a PDF [Item ${i}]`,
			{
				itemIndex: i,
				description: 'Provide a PDF file, for example converted in a previous node.',
			},
		);
	}
	if (buffer.length > maxBytes) {
		throw new NodeOperationError(
			this.getNode(),
			`The PDF is larger than ${maxBytes / MEGABYTE} MB [Item ${i}]`,
			{ itemIndex: i, description: 'Compress or split the PDF.' },
		);
	}
	return { base64: buffer.toString('base64'), fileName: binary.fileName };
}

async function send(this: IExecuteFunctions, i: number, operation: string): Promise<IDataObject> {
	const get = (name: string) => String(this.getNodeParameter(name, i, '') ?? '').trim();
	const extra = this.getNodeParameter('additionalFields', i, {}) as IDataObject;
	const opt = (name: string) => String(extra[name] ?? '').trim();

	const product = PRODUCTS[operation];
	const pdf = await readPdf.call(this, i, (product === 'postal' ? 7 : 10) * MEGABYTE);
	let fileName = opt('fileName') || pdf.fileName || 'document.pdf';
	if (!/\.pdf$/i.test(fileName)) fileName += '.pdf';

	const sender: IDataObject = {
		nombre: get('senderName'),
		razon_social: get('senderCompany'),
		email: get('senderEmail'),
		nif: opt('senderTaxId'),
		telefono: opt('senderPhone'),
		provincia: opt('senderProvince'),
		tipo_persona: opt('senderPersonType') || (get('senderCompany') ? 'juridica' : 'fisica'),
	};
	const body: IDataObject = {
		producto: product,
		referencia_cliente: get('referenceId'),
		remitente: sender,
		documento: { nombre: fileName, base64: pdf.base64 },
		observaciones: opt('notes'),
	};

	if (product !== 'testimonio') {
		const recipient: IDataObject = {
			nombre: get('recipientName'),
			razon_social: get('recipientCompany'),
			nif: opt('recipientTaxId'),
			tipo_persona: opt('recipientPersonType') || (get('recipientCompany') ? 'juridica' : 'fisica'),
		};
		if (product === 'email') recipient.email = get('recipientEmail');
		if (product === 'sms') recipient.telefono = get('recipientPhone').replace(/[\s-]/g, '');
		if (product === 'postal') {
			sender.direccion = get('senderAddress');
			sender.cp = get('senderPostalCode');
			sender.poblacion = get('senderCity');
			recipient.direccion = {
				tipo_via: opt('recipientStreetType') || 'C',
				via: get('recipientStreet'),
				numero: get('recipientNumber'),
				piso: get('recipientFloor'),
				cp: get('recipientPostalCode'),
				poblacion: get('recipientCity'),
				provincia: get('recipientProvince'),
				pais: opt('recipientCountry') || 'ES',
			};
		}
		body.destinatario = recipient;
	}

	const result = (await nfRequest.call(this, i, 'POST', '/envios', { body })) as IDataObject;

	// A repeated reference answers 200 with the ORIGINAL response, which can be a rejection
	if (result.error) {
		throw new NodeOperationError(
			this.getNode(),
			`Nothing was sent: this 'Reference ID' belongs to an earlier rejected request [Item ${i}]`,
			{
				itemIndex: i,
				description: `${String(result.mensaje ?? result.error)} Use a new 'Reference ID'.`,
			},
		);
	}
	return { ...result, duplicado: result.duplicado === true };
}

export class NotificacionesFehacientes implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Notificaciones Fehacientes',
		name: 'notificacionesFehacientes',
		icon: { light: 'file:../../icons/nf.svg', dark: 'file:../../icons/nf.dark.svg' },
		group: ['output'],
		version: 1,
		subtitle: '={{$parameter["operation"] + ": " + $parameter["resource"]}}',
		description: 'Send burofax postal letters, certified email and certified SMS in Spain',
		defaults: { name: 'Notificaciones Fehacientes' },
		usableAsTool: true,
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		credentials: [{ name: 'notificacionesFehacientesApi', required: true }],
		properties,
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const output: INodeExecutionData[] = [];

		for (let i = 0; i < items.length; i++) {
			try {
				const operation = this.getNodeParameter('operation', i) as string;
				const pairedItem = { item: i };
				let json: IDataObject;

				if (SEND_OPERATIONS.includes(operation)) {
					json = await send.call(this, i, operation);
				} else if (operation === 'get') {
					const id = String(this.getNodeParameter('shipmentId', i)).trim();
					json = (await nfRequest.call(
						this,
						i,
						'GET',
						`/envios/${encodeURIComponent(id)}`,
					)) as IDataObject;
				} else if (operation === 'getByReference') {
					const reference = String(this.getNodeParameter('lookupReference', i)).trim();
					json = (await nfRequest.call(this, i, 'GET', '/envios', {
						qs: { referencia_cliente: reference },
					})) as IDataObject;
				} else if (operation === 'calculate') {
					const pdf = await readPdf.call(this, i, 7 * MEGABYTE);
					json = (await nfRequest.call(this, i, 'POST', '/presupuesto', {
						body: { documento: { base64: pdf.base64 } },
					})) as IDataObject;
				} else if (operation === 'download') {
					const id = String(this.getNodeParameter('shipmentId', i)).trim();
					const type = this.getNodeParameter('documentType', i) as string;
					const field = this.getNodeParameter('outputBinaryField', i) as string;
					const file = (await nfRequest.call(
						this,
						i,
						'GET',
						`/envios/${encodeURIComponent(id)}/documentos/${encodeURIComponent(type)}`,
						{ binary: true },
					)) as ArrayBuffer;
					const binary = await this.helpers.prepareBinaryData(
						Buffer.from(file),
						`${id}-${type}.pdf`,
						'application/pdf',
					);
					output.push({
						json: { id, tipo: type },
						binary: { [field]: binary },
						pairedItem,
					});
					continue;
				} else {
					throw new NodeOperationError(this.getNode(), `Unknown operation '${operation}'`, {
						itemIndex: i,
					});
				}

				output.push({ json, pairedItem });
			} catch (error) {
				if (this.continueOnFail()) {
					output.push({
						json: { error: error.message, description: error.description ?? undefined },
						pairedItem: { item: i },
					});
					continue;
				}
				// API errors already carry the item, HTTP code and hint
				if (error instanceof NodeApiError) throw new NodeApiError(this.getNode(), error as never);
				throw new NodeOperationError(this.getNode(), error, { itemIndex: i });
			}
		}

		return [output];
	}
}
