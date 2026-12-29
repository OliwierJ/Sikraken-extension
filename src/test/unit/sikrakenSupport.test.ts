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

	test('explains function pointer and variadic parameters', () => {
		assert.deepStrictEqual(
			getUnsupportedParameterKinds(
				'int inspect(int (*callback)(int), const char *format, ...) { return 0; }',
				'inspect',
			),
			['function pointer', 'variadic'],
		);
	});

	test('does not classify accepted parameter types as unsupported', () => {
		assert.deepStrictEqual(
			getUnsupportedParameterKinds(
				'int inspect(int value, unsigned long count, enum Level level, '
				+ 'struct Limits *limits, struct Limits **nested, const int values[10]) { return 0; }',
				'inspect',
		),
			[],
		);
	});

	test('detects anonymous struct parameters and struct typedef parameters as unsupported', () => {
		assert.deepStrictEqual(
			getUnsupportedParameterKinds(
				'typedef struct { int minimum; int maximum; } Limits; '
				+ 'int inspect(struct { int minimum; int maximum; } limits, Limits other) { return 0; }',
				'inspect',
			),
			['by-value struct'],
		);
	});

	test('accepts struct arrays and detects typedef function pointers', () => {
		assert.deepStrictEqual(
			getUnsupportedParameterKinds(
				'typedef int (*Callback)(int); '
				+ 'int inspect(struct Limits limits[4], Callback callback) { return callback(0); }',
				'inspect',
			),
			['function pointer'],
		);
	});
});
