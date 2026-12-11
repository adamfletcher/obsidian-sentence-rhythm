import * as assert from 'assert';
import {
	classNamesForIndex,
	colorForNewGroup,
	DEFAULT_FINAL_COLOR,
	DEFAULT_RANGE_COLORS,
	defaultRanges,
	finalRangeRowLabels,
	migrateSettings,
	newRange,
	parseMaxWords,
	rangeIndexForWordCount,
	rangeRowLabels,
	sortRanges,
} from './highlight-ranges';

const ranges = defaultRanges();
const r = (maxWords: number) => ({ maxWords, color: '#000000' });

// rangeIndexForWordCount: default boundaries
assert.strictEqual(rangeIndexForWordCount(1, ranges), 0);
assert.strictEqual(rangeIndexForWordCount(2, ranges), 0);
assert.strictEqual(rangeIndexForWordCount(3, ranges), 1);
assert.strictEqual(rangeIndexForWordCount(5, ranges), 1);
assert.strictEqual(rangeIndexForWordCount(6, ranges), 2);
assert.strictEqual(rangeIndexForWordCount(10, ranges), 2);
assert.strictEqual(rangeIndexForWordCount(11, ranges), 3);
assert.strictEqual(rangeIndexForWordCount(20, ranges), 3);
assert.strictEqual(rangeIndexForWordCount(21, ranges), 4);

// Zero, one and many ranges
assert.strictEqual(rangeIndexForWordCount(3, []), 0);
assert.strictEqual(rangeIndexForWordCount(3, [r(3)]), 0);
assert.strictEqual(rangeIndexForWordCount(4, [r(3)]), 1);
const seven = [1, 2, 3, 4, 5, 6, 7].map(r);
assert.strictEqual(rangeIndexForWordCount(7, seven), 6);
assert.strictEqual(rangeIndexForWordCount(8, seven), 7);

// Unsorted input and NaN entries
assert.strictEqual(rangeIndexForWordCount(7, [r(10), r(5), r(20)]), 1);
assert.strictEqual(rangeIndexForWordCount(1, [r(Number.NaN), r(5), r(10)]), 0);

// sortRanges is stable
const a = r(5), b = r(5), c = r(1);
assert.deepStrictEqual(sortRanges([a, b, c]), [c, a, b]);
assert.strictEqual(sortRanges([a, b, c])[1], a);

// classNamesForIndex
assert.strictEqual(classNamesForIndex(0, 5), 'sentence-length-range sentence-length-range-0 sentence-length-xs');
assert.strictEqual(classNamesForIndex(4, 5), 'sentence-length-range sentence-length-range-4 sentence-length-xl');
assert.strictEqual(classNamesForIndex(0, 4), 'sentence-length-range sentence-length-range-0');
assert.strictEqual(classNamesForIndex(5, 6), 'sentence-length-range sentence-length-range-5');

// colorForNewGroup / newRange
assert.strictEqual(colorForNewGroup(5), DEFAULT_RANGE_COLORS[5]);
assert.strictEqual(colorForNewGroup(6), DEFAULT_RANGE_COLORS[6]);
assert.strictEqual(colorForNewGroup(7), '#ffffff');
assert.deepStrictEqual(newRange(ranges), { maxWords: 25, color: DEFAULT_RANGE_COLORS[5] });
assert.deepStrictEqual(newRange([]), { maxWords: 5, color: DEFAULT_RANGE_COLORS[1] });

// parseMaxWords
assert.strictEqual(parseMaxWords('12'), 12);
assert.strictEqual(parseMaxWords(' 3 '), 3);
assert.strictEqual(parseMaxWords('0'), null);
assert.strictEqual(parseMaxWords('-1'), null);
assert.strictEqual(parseMaxWords('2.5'), null);
assert.strictEqual(parseMaxWords(''), null);
assert.strictEqual(parseMaxWords('abc'), null);

// Labels
assert.deepStrictEqual(rangeRowLabels(0, ranges), { prefix: '1 –', suffix: 'words', empty: false });
assert.deepStrictEqual(rangeRowLabels(1, ranges), { prefix: '3 –', suffix: 'words', empty: false });
assert.deepStrictEqual(rangeRowLabels(0, [r(1)]), { prefix: '1 –', suffix: 'word', empty: false });
assert.deepStrictEqual(rangeRowLabels(1, [r(2), r(3)]), { prefix: '3 –', suffix: 'words', empty: false });
assert.deepStrictEqual(rangeRowLabels(1, [r(5), r(5)]), { prefix: '6 –', suffix: 'words', empty: true });
assert.deepStrictEqual(finalRangeRowLabels(ranges), { prefix: '21+', suffix: 'words', empty: false });
assert.deepStrictEqual(finalRangeRowLabels([]), { prefix: '1+', suffix: 'words', empty: false });

// Migration: full legacy data
const legacy = migrateSettings({
	xsColor: '#111111', smColor: '#222222', mdColor: '#333333', lgColor: '#444444', xlColor: '#555555',
	textColor: '#000000', enabled: true,
	xsThreshold: 3, smThreshold: 6, mdThreshold: 12, lgThreshold: 25,
});
assert.deepStrictEqual(legacy.ranges, [
	{ maxWords: 3, color: '#111111' },
	{ maxWords: 6, color: '#222222' },
	{ maxWords: 12, color: '#333333' },
	{ maxWords: 25, color: '#444444' },
]);
assert.strictEqual(legacy.finalColor, '#555555');
assert.strictEqual(legacy.textColor, '#000000');
assert.strictEqual(legacy.enabled, true);
for (const key of ['xsColor', 'xlColor', 'xsThreshold', 'lgThreshold']) {
	assert.ok(!(key in legacy), `${key} should be removed`);
}

// Migration: partial legacy data
const partial = migrateSettings({ smThreshold: 7, mdColor: '#abcdef' });
assert.deepStrictEqual(partial.ranges, [
	{ maxWords: 2, color: DEFAULT_RANGE_COLORS[0] },
	{ maxWords: 7, color: DEFAULT_RANGE_COLORS[1] },
	{ maxWords: 10, color: '#abcdef' },
	{ maxWords: 20, color: DEFAULT_RANGE_COLORS[3] },
]);
assert.strictEqual(partial.finalColor, DEFAULT_FINAL_COLOR);

// Migration: already new data (sorted on load)
const current = migrateSettings({ ranges: [r(8), r(4)], finalColor: '#fefefe' });
assert.deepStrictEqual(current.ranges, [r(4), r(8)]);
assert.strictEqual(current.finalColor, '#fefefe');

// Migration: experimental ranges/catchAll shape
const experimental = migrateSettings({
	ranges: [{ id: 'xs', color: '#aaaaaa', maxWords: 2 }],
	catchAll: { id: 'xl', color: '#bbbbbb' },
});
assert.deepStrictEqual(experimental.ranges, [{ maxWords: 2, color: '#aaaaaa' }]);
assert.strictEqual(experimental.finalColor, '#bbbbbb');
assert.ok(!('catchAll' in experimental));

// Migration: empty data
for (const empty of [undefined, null, {}]) {
	const migrated = migrateSettings(empty);
	assert.deepStrictEqual(migrated.ranges, defaultRanges());
	assert.strictEqual(migrated.finalColor, DEFAULT_FINAL_COLOR);
}

// Migration: invalid ranges fall back to defaults
assert.deepStrictEqual(migrateSettings({ ranges: [{ maxWords: 'x' }] }).ranges, defaultRanges());
