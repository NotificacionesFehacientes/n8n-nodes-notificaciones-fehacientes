const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { node } = require('./harness');
const {
	NotificacionesFehacientesTrigger,
} = require('../dist/nodes/NotificacionesFehacientesTrigger/NotificacionesFehacientesTrigger.node.js');

const dir = path.join(__dirname, '..', 'examples');
const types = {
	notificacionesFehacientes: node.description,
	notificacionesFehacientesTrigger: new NotificacionesFehacientesTrigger().description,
};

for (const file of fs.readdirSync(dir)) {
	test(`example ${file} matches the node definition`, () => {
		const workflow = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8'));
		assert.equal(workflow.active, false);
		const names = new Set(workflow.nodes.map((n) => n.name));
		for (const [from, { main }] of Object.entries(workflow.connections)) {
			assert.ok(names.has(from));
			for (const link of main.flat()) assert.ok(names.has(link.node));
		}
		let own = 0;
		for (const n of workflow.nodes) {
			const [pkg, type] = n.type.split('.');
			if (pkg !== 'n8n-nodes-notificaciones-fehacientes') continue;
			own++;
			const description = types[type];
			const visible = (p) =>
				Object.entries(p.displayOptions?.show ?? {}).every(([k, v]) => v.includes(n.parameters[k]));
			for (const key of Object.keys(n.parameters)) {
				assert.ok(
					description.properties.some((p) => p.name === key && visible(p)),
					`${n.name}: unknown parameter ${key}`,
				);
			}
			for (const p of description.properties.filter((x) => x.required && x.default === '')) {
				if (visible(p)) assert.ok(n.parameters[p.name], `${n.name}: missing ${p.name}`);
			}
		}
		assert.ok(own > 0);
	});
}
