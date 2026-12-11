import { findSentenceRanges, SentenceBoundaryOptions } from './sentence-boundaries';
import { classNamesForIndex, HighlightRange, rangeIndexForWordCount } from './highlight-ranges';

export interface SentenceHighlightSettings extends SentenceBoundaryOptions {
	enabled: boolean;
	ranges: HighlightRange[];
}

export interface NumberRange {
	min: number;
	max: number;
}

export interface SentenceHighlight {
	start: number;
	end: number;
	rangeIndex: number;
	className: string;
}

export function getSentenceHighlights(
	text: string,
	settings: SentenceHighlightSettings,
	skipRanges: NumberRange[] = [],
): SentenceHighlight[] {
	if (!settings.enabled) {
		return [];
	}

	const groupCount = settings.ranges.length + 1;

	return findSentenceRanges(text, settings)
		.filter(sentence => !skipRanges.some(range => sentence.start <= range.max && sentence.end > range.min))
		.map(sentence => {
			const rangeIndex = rangeIndexForWordCount(sentence.wordCount, settings.ranges);

			return {
				start: sentence.start,
				end: sentence.end,
				rangeIndex,
				className: classNamesForIndex(rangeIndex, groupCount),
			};
		});
}
