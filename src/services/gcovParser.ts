export function parseGcov(text: string): { covered: number[]; missed: number[]; partial: number[] } {
	const covered: number[] = [];
	const missed: number[] = [];
	const branchCounts = new Map<number, { taken: number; missed: number }>();
	let currentLine: number | undefined;
	for (const row of text.split('\n')) {
		const match = row.match(/^\s*([^:]+):\s*(\d+):/);
		if (match) {
			const count = match[1].trim();
			const line = Number(match[2]);
			currentLine = line > 0 && count !== '-' ? line - 1 : undefined;
			if (line === 0 || count === '-') {
				continue;
			}
			(count === '#####' || count === '=====' ? missed : covered).push(line - 1);
			continue;
		}

		const branch = row.match(/^\s*branch\s+\d+\s+(?:taken\s+(\d+)|never executed)\b/);
		if (!branch || currentLine === undefined) {
			continue;
		}
		const counts = branchCounts.get(currentLine) ?? { taken: 0, missed: 0 };
		const taken = branch[1] === undefined ? 0 : Number(branch[1]);
		counts.taken += taken;
		counts.missed += taken === 0 ? 1 : 0;
		branchCounts.set(currentLine, counts);
	}
	const partial = [...branchCounts]
		.filter(([line, counts]) => counts.taken > 0 && counts.missed > 0 && covered.includes(line))
		.map(([line]) => line);
	const partialLines = new Set(partial);
	return { covered: covered.filter((line) => !partialLines.has(line)), missed, partial };
}
