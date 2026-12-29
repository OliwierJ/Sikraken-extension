import * as assert from 'node:assert';
import { parseGcov } from '../../services/gcovParser';

suite('Unit: gcov parser', () => {
	test('separates covered and missed source lines and ignores non-source rows', () => {
		const report = [
			'-:    0:Source:example.c',
			'        -:    1:int example(int value) {',
			'       1:    2:  if (value) {',
			'    #####:    3:    return 1;',
			'    =====:    4:  }',
			'        1:    5:  return 0;',
			'branch  0 taken 1',
			'branch  1 never executed',
			'       1:    6:  if (value > 1) {',
			'branch  0 taken 2',
			'branch  1 taken 3',
			'        -:    6:}',
		].join('\n');

		assert.deepStrictEqual(parseGcov(report), {
			covered: [1, 5],
			missed: [2, 3],
			partial: [4],
		});
	});
});
