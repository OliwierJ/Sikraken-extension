import * as assert from 'node:assert';
import { parseFunctionConditions } from '../../services/sikrakenConditions';

suite('Unit: Sikraken condition annotations', () => {
	test('parses all supported condition types and semicolon-separated expressions', () => {
		const source = [
			"///sik require 'size > 0; length(buf) >= size'.",
			"///sik ensure 'result >= 0'; 'result < size'",
			"///sik assume '12: size > 0; 15: buf != 0'",
			'///sik check 18: result != 0',
			'int process(char *buf, int size) {',
			'\treturn size;',
			'}',
		].join('\n');

		assert.deepStrictEqual(parseFunctionConditions(source, 4), [
			{ kind: 'requires', expression: 'size > 0' },
			{ kind: 'requires', expression: 'length(buf) >= size' },
			{ kind: 'ensures', expression: 'result >= 0' },
			{ kind: 'ensures', expression: 'result < size' },
			{ kind: 'assume', expression: 'size > 0', line: 12 },
			{ kind: 'assume', expression: 'buf != 0', line: 15 },
			{ kind: 'check', expression: 'result != 0', line: 18 },
		]);
	});

	test('does not read annotations belonging to a previous function', () => {
		const source = [
			"///sik require 'old_condition'",
			'int first(void) { return 0; }',
			'',
			'int selected(void) { return 1; }',
		].join('\n');

		assert.deepStrictEqual(parseFunctionConditions(source, 3), []);
	});

	test('rejects invalid annotation kinds, empty entries, and assume/check without a source line', () => {
		assert.throws(
			() => parseFunctionConditions('///sik unknown value\nint f(void) {}', 1),
			/Invalid Sikraken annotation/,
		);
		assert.throws(
			() => parseFunctionConditions("///sik require 'a > 0;'\nint f(void) {}", 1),
			/cannot contain empty conditions/,
		);
		assert.throws(
			() => parseFunctionConditions("///sik assume 'value > 0'\nint f(void) {}", 1),
			/must include a source line/,
		);
	});
});
