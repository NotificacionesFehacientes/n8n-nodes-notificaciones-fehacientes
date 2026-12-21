# n8n-nodes-notificaciones-fehacientes

n8n community node for [Notificaciones Fehacientes](https://www.notificacionesfehacientes.es/api) (NF, Spain): send **burofax** postal letters, **certified email** (*email certificado*), **certified SMS** (*SMS certificado*) and request a **notarial testimony** from your workflows. Track status, download the evidence PDFs and react to signed webhooks.

Typical uses: unpaid invoices and debt collection, contract termination notices, formal notices to customers, tenants or suppliers.

📄 [Documentación en español](README.es.md)

[n8n](https://n8n.io/) is a [fair-code licensed](https://docs.n8n.io/reference/license/) workflow automation platform.

- [Installation](#installation)
- [Credentials](#credentials)
- [Operations](#operations)
- [Trigger](#trigger)
- [Example workflows](#example-workflows)
- [Good to know](#good-to-know)

## Installation

Follow the [community nodes installation guide](https://docs.n8n.io/integrations/community-nodes/installation/). In a self-hosted instance: **Settings → Community Nodes → Install**, then enter `n8n-nodes-notificaciones-fehacientes`.

## Credentials

1. Create an account at [app.notificacionesfehacientes.es](https://app.notificacionesfehacientes.es) and add credits.
2. Ask for an API key at clientes@notificacionesfehacientes.es.
3. In n8n, create a **Notificaciones Fehacientes API** credential:

| Field | Value |
|---|---|
| API Key | `nfk_live_…`, sent in the `X-API-Key` header |
| Webhook Signing Secret | Only for the trigger node |
| Base URL | Keep the default. Change it only to use a mock server |

The credential test asks for the cost of a one-page PDF. It sends no shipment and spends no credits.

## Operations

| Resource | Operation | Result |
|---|---|---|
| Shipment | Send Burofax (Postal Letter) | Registered postal letter in Spain |
| Shipment | Send Certified Email | Email with delivery evidence |
| Shipment | Send Certified SMS | SMS with delivery evidence |
| Shipment | Request Notarial Testimony | Testimony of a PDF issued by a notary |
| Shipment | Get / Get by Reference | Status, dates, opening and available documents |
| Document | Download | A PDF as binary data: notified document, delivery, opening, posting or final certificate, testimony |
| Quote | Calculate | Pages and credits per channel, without sending |

Send operations read the PDF from a binary field (`data` by default). Maximum size: 10 MB, or 7 MB and 100 pages for burofax.

### Cost

| Product | Credits |
|---|---|
| Certified email | 1 |
| Certified SMS | 1 |
| Burofax postal | 6 up to 10 pages, +0.20 per extra page |
| Notarial testimony | 6 |

Prices in euros are on the [website](https://www.notificacionesfehacientes.es/tarifas). Use **Quote → Calculate** to get the current cost of a given PDF.

## Trigger

**Notificaciones Fehacientes Trigger** starts a workflow on status changes: accepted, in transit, delivered, not delivered, cancelled, opened and updated.

1. Add the trigger and copy its **Production URL** (it must be public `https`).
2. Send that URL to clientes@notificacionesfehacientes.es. You receive the signing secret.
3. Save the secret in the credential, activate the workflow and confirm, so that the URL gets enabled.

Every request is checked: `X-NF-Signature` must be the HMAC-SHA256 of the raw body. Unsigned or altered requests get `401` and do not start the workflow. Repeated event IDs are skipped (the last 1000 are remembered). Events are delivered in batches every 30 minutes; use **Get** as the source of truth.

## Example workflows

Import them from the menu **Import from File** in the n8n editor. They are inactive and contain sample data.

| File | What it does |
|---|---|
| [unpaid-invoice-burofax.json](examples/unpaid-invoice-burofax.json) | Unpaid invoice → burofax |
| [payment-reminder-certified-email.json](examples/payment-reminder-certified-email.json) | Payment reminder by certified email |
| [delivered-download-certificate.json](examples/delivered-download-certificate.json) | Delivered webhook → download the certificate |

## Good to know

- **Free sandbox.** Ask for a test key (`nfk_test_…`) and use it in the credential: nothing is sent or charged, shipments end as delivered in about 30 seconds and the certificates are samples with no legal value. With a live key (`nfk_live_…`) every send is real and paid.
- **Reference ID** is your idempotency key. Repeating it returns the original response with `duplicado: true` and nothing is sent or charged again. Build it from your data (for example the invoice number), not from the execution ID.
- After a `402` (not enough credits) top up and retry with the same reference. If you already resent it under another one, do not reuse the original.
- After a network failure or a `5xx`, retry with the **same** reference.
- Rate limit: 120 requests per minute per key. For large batches use **Loop Over Items** with a **Wait** node.
- As an AI agent tool, the send operations spend credits. Add a human approval step.
- **Legal scope:** NF provides electronic delivery evidence with qualified electronic seal and qualified timestamp. It is **not** a qualified electronic registered delivery service (QERDS) under eIDAS. A court assesses the evidence. Check with your lawyer which channel your case needs.

## Compatibility

Built with `@n8n/node-cli` and no runtime dependencies. Tested with a mock API server; see the repository tests.

## Resources

- [API documentation](https://www.notificacionesfehacientes.es/api/documentacion)
- [n8n community nodes documentation](https://docs.n8n.io/integrations/#community-nodes)

## License

[MIT](LICENSE)
