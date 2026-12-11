import * as assert from 'assert';
import { getSentenceHighlights, SentenceHighlightSettings } from './highlight-categories';
import { defaultRanges } from './highlight-ranges';

const defaultHighlightSettings: SentenceHighlightSettings = {
	ranges: defaultRanges(),
	enabled: true,
	treatLineBreakAsSentenceEnd: false,
	periodExclusionsEnabled: false,
	periodExclusions: [],
};

const xs = 'sentence-length-range sentence-length-range-0 sentence-length-xs';
const sm = 'sentence-length-range sentence-length-range-1 sentence-length-sm';
const md = 'sentence-length-range sentence-length-range-2 sentence-length-md';

assert.deepStrictEqual(
	getSentenceHighlights('One sentence. Another sentence.', {
		...defaultHighlightSettings,
		enabled: false,
	}),
	[]
);

assert.deepStrictEqual(
	getSentenceHighlights('One sentence. Another sentence.', defaultHighlightSettings),
	[
		{ start: 0, end: 13, rangeIndex: 0, className: xs },
		{ start: 14, end: 31, rangeIndex: 0, className: xs },
	]
);

assert.deepStrictEqual(
	getSentenceHighlights('Tiny. Medium sized sentence here. A much longer sentence has more than five words.', defaultHighlightSettings),
	[
		{ start: 0, end: 5, rangeIndex: 0, className: xs },
		{ start: 6, end: 33, rangeIndex: 1, className: sm },
		{ start: 34, end: 82, rangeIndex: 2, className: md },
	]
);

assert.deepStrictEqual(
	getSentenceHighlights(
		'Code sentence. Good sentence. Link sentence.',
		defaultHighlightSettings,
		[
			{ min: 0, max: 14 },
			{ min: 30, max: 44 },
		],
	),
	[
		{ start: 15, end: 29, rangeIndex: 0, className: xs },
	]
);

assert.deepStrictEqual(
	getSentenceHighlights(
		'Before sentence. Middle sentence. After sentence.',
		defaultHighlightSettings,
		[
			{ min: 17, max: 33 },
		],
	),
	[
		{ start: 0, end: 16, rangeIndex: 0, className: xs },
		{ start: 34, end: 49, rangeIndex: 0, className: xs },
	]
);

assert.deepStrictEqual(
	getSentenceHighlights('Fortunately, Dr. Smith is here.', {
		...defaultHighlightSettings,
		periodExclusionsEnabled: true,
		periodExclusions: ['Dr'],
	}),
	[
		{ start: 0, end: 31, rangeIndex: 1, className: sm },
	]
);

// Not exactly 5 groups: no legacy classes
assert.deepStrictEqual(
	getSentenceHighlights('One sentence. A slightly longer sentence here.', {
		...defaultHighlightSettings,
		ranges: [{ maxWords: 3, color: '#000000' }],
	}),
	[
		{ start: 0, end: 13, rangeIndex: 0, className: 'sentence-length-range sentence-length-range-0' },
		{ start: 14, end: 46, rangeIndex: 1, className: 'sentence-length-range sentence-length-range-1' },
	]
);
