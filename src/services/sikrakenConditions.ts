export type SikrakenCondition =
	| { kind: 'requires' | 'ensures'; expression: string }
	| { kind: 'assume' | 'check'; expression: string; line: number };

const ANNOTATION_PREFIX = /^\s*\/\/\/\s*sik(?:\b|:)/i;
const ANNOTATION = /^\s*\/\/\/\s*sik\s*:?\s*(requires?|assume|ensures?|check)\s+(.+?)\s*$/i;

export function parseFunctionConditions(source: string, functionStartLine: number): SikrakenCondition[] {
	const lines = source.split(/\r?\n/);
	if (!Number.isInteger(functionStartLine) || functionStartLine < 0 || functionStartLine >= lines.length) {
		throw new Error('Could not locate the selected function while reading Sikraken annotations.');
	}

	const annotations: string[] = [];
	for (let lineIndex = functionStartLine - 1; lineIndex >= 0; lineIndex--) {
		const line = lines[lineIndex].trim();
		if (line.length === 0) {
			continue;
		}
		if (!ANNOTATION_PREFIX.test(lines[lineIndex])) {
			break;
		}
		annotations.unshift(lines[lineIndex]);
	}

	return annotations.flatMap(parseAnnotation);
}

function parseAnnotation(line: string): SikrakenCondition[] {
	const match = ANNOTATION.exec(line);
	if (!match) {
		throw new Error(`Invalid Sikraken annotation: ${line.trim()}. Expected "///sik require|assume|ensure|check ...".`);
	}

	const kind = normalizeKind(match[1]);
	const payload = match[2].replace(/(['"])\.$/, '$1');
	const expressions = splitExpressions(payload);
	return expressions.map((expression) => {
		const value = unwrapOuterQuotes(expression).trim();
		if (value.length === 0) {
			throw new Error(`Sikraken ${kind} annotation contains an empty condition.`);
		}
		if (kind === 'assume' || kind === 'check') {
			const locationMatch = /^(\d+)\s*:\s*([\s\S]+)$/.exec(value);
			if (!locationMatch) {
				throw new Error(`Sikraken ${kind} annotations must include a source line, for example "///sik ${kind} 42: ${value}".`);
			}
			const lineNumber = Number(locationMatch[1]);
			const condition = locationMatch[2].trim();
			if (!Number.isSafeInteger(lineNumber) || lineNumber < 1 || condition.length === 0) {
				throw new Error(`Invalid source line or condition in Sikraken ${kind} annotation: ${value}`);
			}
			return { kind, expression: condition, line: lineNumber };
		}
		return { kind, expression: value };
	});
}

function normalizeKind(kind: string): SikrakenCondition['kind'] {
	switch (kind.toLowerCase()) {
		case 'require':
		case 'requires':
			return 'requires';
		case 'ensure':
		case 'ensures':
			return 'ensures';
		case 'assume':
			return 'assume';
		case 'check':
			return 'check';
		default:
			throw new Error(`Unsupported Sikraken condition type: ${kind}`);
	}
}

function splitExpressions(value: string): string[] {
	const firstPass = splitAtUnquotedSemicolons(value);
	const expressions = firstPass.flatMap((part) => {
		const unwrapped = unwrapOuterQuotes(part);
		return unwrapped !== part.trim() && unwrapped.includes(';')
			? splitAtUnquotedSemicolons(unwrapped)
			: [unwrapped];
	});
	if (expressions.some((expression) => expression.trim().length === 0)) {
		throw new Error('Sikraken annotations cannot contain empty conditions around a semicolon.');
	}
	return expressions;
}

function splitAtUnquotedSemicolons(value: string): string[] {
	const expressions: string[] = [];
	let start = 0;
	let quote: "'" | '"' | undefined;
	let escaped = false;

	for (let index = 0; index < value.length; index++) {
		const character = value[index];
		if (escaped) {
			escaped = false;
		} else if (character === '\\') {
			escaped = true;
		} else if (quote) {
			if (character === quote) {
				quote = undefined;
			}
		} else if (character === "'" || character === '"') {
			quote = character;
		} else if (character === ';') {
			expressions.push(value.slice(start, index).trim());
			start = index + 1;
		}
	}

	if (quote) {
		throw new Error('Unterminated quote in Sikraken annotation.');
	}
	expressions.push(value.slice(start).trim());
	return expressions;
}

function unwrapOuterQuotes(value: string): string {
	const trimmed = value.trim();
	if (trimmed.length < 2) {
		return trimmed;
	}
	const quote = trimmed[0];
	if ((quote !== "'" && quote !== '"') || trimmed.at(-1) !== quote) {
		return trimmed;
	}
	return trimmed.slice(1, -1).trim();
}
