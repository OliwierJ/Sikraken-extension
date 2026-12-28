export function getUnsupportedParameterKinds(functionSource: string, functionName: string): string[] {
	const functionMatch = new RegExp(`\\b${escapeRegExp(functionName)}\\s*\\(`).exec(functionSource);
	if (!functionMatch) {
		return [];
	}

	const openParen = functionSource.indexOf('(', functionMatch.index);
	let depth = 1;
	let closeParen = openParen + 1;
	for (; closeParen < functionSource.length && depth > 0; closeParen++) {
		if (functionSource[closeParen] === '(') {
			depth++;
		} else if (functionSource[closeParen] === ')') {
			depth--;
		}
	}
	if (depth !== 0) {
		return [];
	}

	const parameters = splitParameters(functionSource.slice(openParen + 1, closeParen - 1));
	const unsupported: string[] = [];
	if (parameters.some((parameter) => /\bstruct\s+[A-Za-z_]\w*\b/.test(parameter) && !parameter.includes('*'))) {
		unsupported.push('by-value struct');
	}
	if (parameters.some((parameter) => /\bvoid\s*\*/.test(parameter))) {
		unsupported.push('void *');
	}
	return unsupported;
}

function splitParameters(parameters: string): string[] {
	const parts: string[] = [];
	let start = 0;
	let depth = 0;
	for (let index = 0; index < parameters.length; index++) {
		if (parameters[index] === '(' || parameters[index] === '[') {
			depth++;
		} else if (parameters[index] === ')' || parameters[index] === ']') {
			depth--;
		} else if (parameters[index] === ',' && depth === 0) {
			parts.push(parameters.slice(start, index).trim());
			start = index + 1;
		}
	}
	const last = parameters.slice(start).trim();
	if (last) {
		parts.push(last);
	}
	return parts;
}

function escapeRegExp(value: string): string {
	return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
