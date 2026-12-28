import * as assert from 'node:assert';
import { getUnsupportedParameterKinds } from '../../services/sikrakenSupport';

suite('Unit: Sikraken parameter support', () => {
	test('explains unsupported struct-by-value and void pointer parameters', () => {
		assert.deepStrictEqual(
			getUnsupportedParameterKinds('int inspect(struct Limits limits, const void *data) { return 0; }', 'inspect'),
			['by-value struct', 'void *'],
		);
	});

	test('does not classify supported struct pointers or ordinary parameters as unsupported', () => {
		assert.deepStrictEqual(
			getUnsupportedParameterKinds('int inspect(struct Limits *limits, int value) { return value; }', 'inspect'),
			[],
		);
	});
});
