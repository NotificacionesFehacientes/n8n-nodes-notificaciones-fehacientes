# Changelog

## 0.1.2

- Docs: free sandbox with `nfk_test_` keys. No code changes.

## 0.1.1

- Publish as a public package (0.1.0 never reached npm).

## 0.1.0

- Trigger: answer `{"received":true}` when a workflow starts. n8n 2.50 answered the literal text `firstEntryJson` (found loading the node in a real n8n 2.50.16 against a fake API).
- Node: send burofax postal letters, certified email, certified SMS and notarial testimony; get a shipment by ID or reference; download documents; calculate the cost of a PDF.
- Trigger: status webhooks with HMAC-SHA256 signature verification.
