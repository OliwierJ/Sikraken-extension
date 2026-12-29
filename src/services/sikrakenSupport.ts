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
	const rules = [
		{
			kind: 'by-value struct',
			matches: (parameter: string) => isByValueStructParameter(parameter, functionSource),
		},
		{
			kind: 'void *',
			matches: (parameter: string) => /\bvoid\s*\*/.test(parameter),
		},
		{
			kind: 'function pointer',
			matches: (parameter: string) => isFunctionPointerParameter(parameter, functionSource),
		},
		{
			kind: 'variadic',
			matches: (parameter: string) => /\.\.\./.test(parameter),
		},
	];
	for (const rule of rules) {
		if (parameters.some(rule.matches)) {
			unsupported.push(rule.kind);
		}
	}
	return unsupported;
}

function isByValueStructParameter(parameter: string, functionSource: string): boolean {
	if (/\bstruct\s+(?:[A-Za-z_]\w*\b|\{)/.test(parameter)) {
		return !hasPointerDeclarator(parameter) && !hasArrayDeclarator(parameter);
	}

	const knownStructTypedefs = findStructTypedefNames(functionSource);
	const declarationWords = parameter.match(/[A-Za-z_]\w*/g) ?? [];
	return declarationWords.some((word, index) =>
		knownStructTypedefs.has(word)
		&& index < declarationWords.length - 1
		&& !hasPointerDeclarator(parameter)
		&& !hasArrayDeclarator(parameter),
	);
}

function hasPointerDeclarator(parameter: string): boolean {
	return parameter.includes('*');
}

function hasArrayDeclarator(parameter: string): boolean {
	return /\[[^\]]*\]/.test(parameter);
}

function findStructTypedefNames(functionSource: string): Set<string> {
	const names = new Set<string>();
	const typedefPattern = /\btypedef\s+struct(?:\s+[A-Za-z_]\w*)?\s*\{[\s\S]*?\}\s*([A-Za-z_]\w*)\s*;/g;
	for (const match of functionSource.matchAll(typedefPattern)) {
		names.add(match[1]);
	}
	const namedTypedefPattern = /\btypedef\s+struct\s+[A-Za-z_]\w*\s+([A-Za-z_]\w*)\s*;/g;
	for (const match of functionSource.matchAll(namedTypedefPattern)) {
		names.add(match[1]);
	}
	return names;
}

function isFunctionPointerParameter(parameter: string, functionSource: string): boolean {
	if (/\(\s*\*\s*[A-Za-z_]\w*\s*\)\s*\(/.test(parameter)
		|| /\(\s*\*\s*\)\s*\(/.test(parameter)) {
		return true;
	}

	const typedefNames = findFunctionPointerTypedefNames(functionSource);
	const declarationWords = parameter.match(/[A-Za-z_]\w*/g) ?? [];
	return declarationWords.some((word) => typedefNames.has(word));
}

function findFunctionPointerTypedefNames(functionSource: string): Set<string> {
	const names = new Set<string>();
	const typedefPattern = /\btypedef\b[\s\S]*?;/g;
	for (const match of functionSource.matchAll(typedefPattern)) {
		const declaration = match[0];
		const nameMatch = /\(\s*\*\s*([A-Za-z_]\w*)\s*\)\s*\(/.exec(declaration);
		if (!nameMatch) {
			continue;
		}
		names.add(nameMatch[1]);
	}
	return names;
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
