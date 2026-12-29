export function parseGcov(text: string): { covered: number[]; missed: number[] } {
	const covered: number[] = [];
	const missed: number[] = [];
	for (const row of text.split('\n')) {
		const match = row.match(/^\s*([^:]+):\s*(\d+):/);
		if (!match) {
			continue;
		}
		const count = match[1].trim();
		const line = Number(match[2]);
		if (line === 0 || count === '-') {
			continue;
		}
		(count === '#####' || count === '=====' ? missed : covered).push(line - 1);
	}
	return { covered, missed };
}
