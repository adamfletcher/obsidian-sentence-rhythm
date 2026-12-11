export interface HighlightRange {
	maxWords: number;
	color: string;
}

export interface RangeSettings {
	ranges: HighlightRange[];
	finalColor: string;
}

export const DEFAULT_RANGE_COLORS = [
	'#fff2c8',
	'#eadbf6',
	'#c5f2cd',
	'#f9caca',
	'#d1f6f4',
	'#fde2c4',
	'#d6e4fb',
];

export const FALLBACK_RANGE_COLOR = '#ffffff';

const DEFAULT_THRESHOLDS = [2, 5, 10, 20];

export function defaultRanges(): HighlightRange[] {
	return DEFAULT_THRESHOLDS.map((maxWords, index) => ({ maxWords, color: DEFAULT_RANGE_COLORS[index] }));
}

export const DEFAULT_FINAL_COLOR = DEFAULT_RANGE_COLORS[4];

const LEGACY_CLASS_SUFFIXES = ['xs', 'sm', 'md', 'lg', 'xl'];
const LEGACY_GROUP_COUNT = LEGACY_CLASS_SUFFIXES.length;
const LEGACY_THRESHOLD_KEYS = ['xsThreshold', 'smThreshold', 'mdThreshold', 'lgThreshold'];
const LEGACY_COLOR_KEYS = ['xsColor', 'smColor', 'mdColor', 'lgColor', 'xlColor'];

/** Stable sort by maxWords. Ranges without a finite maxWords are dropped. */
export function sortRanges(ranges: HighlightRange[]): HighlightRange[] {
	return ranges
		.filter(range => Number.isFinite(range.maxWords))
		.map((range, index) => ({ range, index }))
		.sort((a, b) => (a.range.maxWords - b.range.maxWords) || (a.index - b.index))
		.map(entry => entry.range);
}

export function rangeIndexForWordCount(wordCount: number, ranges: HighlightRange[]): number {
	const sorted = sortRanges(ranges);

	for (let i = 0; i < sorted.length; i++) {
		if (wordCount <= sorted[i].maxWords) {
			return i;
		}
	}

	return sorted.length;
}

export function classNamesForIndex(index: number, groupCount: number): string {
	const classes = ['sentence-length-range', `sentence-length-range-${index}`];

	if (groupCount === LEGACY_GROUP_COUNT && LEGACY_CLASS_SUFFIXES[index]) {
		classes.push(`sentence-length-${LEGACY_CLASS_SUFFIXES[index]}`);
	}

	return classes.join(' ');
}

/** Color for a new group, where groupCount is the number of groups before it is added (zero based index of the new group). */
export function colorForNewGroup(groupCount: number): string {
	return DEFAULT_RANGE_COLORS[groupCount] ?? FALLBACK_RANGE_COLOR;
}

export function newRange(ranges: HighlightRange[]): HighlightRange {
	const maxes = ranges.map(range => range.maxWords).filter(Number.isFinite);
	const last = maxes.length > 0 ? Math.max(...maxes) : 0;

	// Existing ranges plus the final group
	return { maxWords: last + 5, color: colorForNewGroup(ranges.length + 1) };
}

export function parseMaxWords(value: string): number | null {
	const trimmed = value.trim();

	if (!/^\d+$/.test(trimmed)) {
		return null;
	}

	const parsed = Number(trimmed);
	return parsed > 0 ? parsed : null;
}

export function pluralWords(count: number): string {
	return count === 1 ? 'word' : 'words';
}

export interface RangeRowLabels {
	/** Shown before the max words input, e.g. "3 –" */
	prefix: string;
	/** Shown after the max words input, e.g. "words" */
	suffix: string;
	/** True when the range cannot match any sentence (its max is not above the previous range's max) */
	empty: boolean;
}

/** Labels either side of the max words input for the range at index in a sorted list of ranges. */
export function rangeRowLabels(index: number, sortedRanges: HighlightRange[]): RangeRowLabels {
	const min = index === 0 ? 1 : sortedRanges[index - 1].maxWords + 1;
	const max = sortedRanges[index].maxWords;

	return { prefix: `${min} –`, suffix: pluralWords(max), empty: min > max };
}

/** Labels for the final group, laid out in the same columns as the other rows, e.g. "21+" and "words". */
export function finalRangeRowLabels(sortedRanges: HighlightRange[]): RangeRowLabels {
	const last = sortedRanges.length > 0 ? sortedRanges[sortedRanges.length - 1].maxWords : 0;
	return { prefix: `${last + 1}+`, suffix: 'words', empty: false };
}

function isValidRange(value: unknown): value is HighlightRange {
	if (typeof value !== 'object' || value === null) {
		return false;
	}

	const range = value as Record<string, unknown>;
	return typeof range.maxWords === 'number' && Number.isFinite(range.maxWords) && typeof range.color === 'string';
}

function stringOr(value: unknown, fallback: string): string {
	return typeof value === 'string' ? value : fallback;
}

function numberOr(value: unknown, fallback: number): number {
	return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/**
 * Converts raw saved data into the range based settings shape.
 * Legacy keys (xsThreshold, xsColor, etc.) are removed from the returned object.
 */
export function migrateSettings(raw: Record<string, unknown> | null | undefined): Record<string, unknown> & RangeSettings {
	const data: Record<string, unknown> = { ...(raw ?? {}) };
	let ranges: HighlightRange[];
	let finalColor: string;

	const catchAll = data.catchAll as Record<string, unknown> | undefined;

	if (Array.isArray(data.ranges) && data.ranges.every(isValidRange)) {
		ranges = (data.ranges as HighlightRange[]).map(range => ({ maxWords: range.maxWords, color: range.color }));
		finalColor = stringOr(data.finalColor, stringOr(catchAll?.color, DEFAULT_FINAL_COLOR));
	} else if ([...LEGACY_THRESHOLD_KEYS, ...LEGACY_COLOR_KEYS].some(key => key in data)) {
		ranges = LEGACY_THRESHOLD_KEYS.map((key, index) => ({
			maxWords: numberOr(data[key], DEFAULT_THRESHOLDS[index]),
			color: stringOr(data[LEGACY_COLOR_KEYS[index]], DEFAULT_RANGE_COLORS[index]),
		}));
		finalColor = stringOr(data.xlColor, DEFAULT_FINAL_COLOR);
	} else {
		ranges = defaultRanges();
		finalColor = DEFAULT_FINAL_COLOR;
	}

	for (const key of [...LEGACY_THRESHOLD_KEYS, ...LEGACY_COLOR_KEYS, 'catchAll']) {
		delete data[key];
	}

	return { ...data, ranges: sortRanges(ranges), finalColor };
}
