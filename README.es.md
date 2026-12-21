# n8n-nodes-notificaciones-fehacientes

Nodo de la comunidad de n8n para [Notificaciones Fehacientes](https://www.notificacionesfehacientes.es/api) (NF): envía **burofax postal**, **email certificado** y **SMS certificado** y pide **testimonio notarial** desde tus flujos. Consulta el estado, descarga las actas en PDF y recibe webhooks firmados.

Usos habituales: reclamación de facturas impagadas, comunicaciones de fin de contrato, requerimientos a clientes, inquilinos o proveedores.

[English documentation](README.md)

## Instalación

En n8n autoalojado: **Settings → Community Nodes → Install** y escribe `n8n-nodes-notificaciones-fehacientes`. Guía: [instalación de nodos de la comunidad](https://docs.n8n.io/integrations/community-nodes/installation/).

## Credenciales

1. Crea una cuenta en [app.notificacionesfehacientes.es](https://app.notificacionesfehacientes.es) y recarga créditos.
2. Pide tu clave de API en clientes@notificacionesfehacientes.es.
3. Crea en n8n la credencial **Notificaciones Fehacientes API** y pega la clave. El secreto de firma solo hace falta para el disparador. La URL base se deja como está.

La prueba de la credencial solo pide el coste de un PDF de una página: no envía nada ni gasta créditos.

## Operaciones

| Operación en n8n | Qué hace |
|---|---|
| Send Burofax (Postal Letter) | Carta postal certificada en España |
| Send Certified Email | Email certificado |
| Send Certified SMS | SMS certificado |
| Request Notarial Testimony | Testimonio notarial de un PDF |
| Get / Get by Reference | Estado, fechas, apertura y documentos disponibles |
| Document → Download | Descarga un PDF como dato binario (documento, actas, testimonio) |
| Quote → Calculate | Páginas y créditos por canal, sin enviar |

El PDF se toma de un campo binario (`data` por defecto): 10 MB como máximo, o 7 MB y 100 páginas en burofax.

Coste en créditos: email y SMS 1; burofax 6 hasta 10 páginas y +0,20 por página adicional; testimonio 6. Tarifas en euros en la [web](https://www.notificacionesfehacientes.es/tarifas).

## Disparador (webhooks)

1. Añade **Notificaciones Fehacientes Trigger** y copia su **Production URL** (https pública).
2. Envíala a clientes@notificacionesfehacientes.es; recibirás el secreto de firma.
3. Guarda el secreto en la credencial, activa el flujo y confírmalo para que activen la URL.

El nodo comprueba la firma `X-NF-Signature` (HMAC-SHA256 del cuerpo exacto) y rechaza con `401` lo que no cuadre. Los avisos salen cada 30 minutos.

## Flujos de ejemplo

En [`examples/`](examples): factura impagada → burofax, recordatorio de pago por email certificado y descarga del acta al entregarse.

## Antes de usarlo

- **Entorno de pruebas gratuito:** pide una clave `nfk_test_…` y ponla en la credencial. No se envía ni se cobra nada, los envíos acaban entregados en unos 30 segundos y las actas son de ejemplo, sin validez legal. Con una clave `nfk_live_…` cada envío es real y se cobra.
- **Reference ID** evita envíos dobles: si repites una referencia, no se envía ni se cobra otra vez (`duplicado: true`). Constrúyela con tus datos (número de factura), no con el ID de ejecución.
- Tras un `402` (sin saldo), recarga y repite con la misma referencia (si ya lo reenviaste con otra, no repitas la original). Tras un fallo de red o un `5xx`, repite con la misma.
- Límite: 120 peticiones por minuto y clave.
- **Alcance legal:** NF genera actas con sello electrónico cualificado y sello de tiempo cualificado, pero **no** es un servicio de entrega electrónica certificada cualificado (QERDS) según eIDAS. La prueba la valora el juez. Consulta con tu abogado qué canal necesita tu caso.

Licencia [MIT](LICENSE).
