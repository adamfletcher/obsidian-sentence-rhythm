import { App, ButtonComponent, debounce, Debouncer, Notice, Plugin, PluginSettingTab, Setting } from 'obsidian';
import {
	ViewUpdate,
	PluginValue,
	EditorView,
	ViewPlugin,
	Decoration,
	DecorationSet
} from '@codemirror/view';
import { RangeSetBuilder } from '@codemirror/state';
import { syntaxTree } from '@codemirror/language';
import { DEFAULT_PERIOD_EXCLUSIONS, formatPeriodExclusions, parsePeriodExclusions } from './exclusion-settings';
import { getSentenceHighlights, NumberRange } from './highlight-categories';
import {
	DEFAULT_FINAL_COLOR,
	defaultRanges,
	finalRangeRowLabels,
	HighlightRange,
	migrateSettings,
	newRange,
	parseMaxWords,
	rangeRowLabels,
	sortRanges,
} from './highlight-ranges';

interface SentenceRhythmPluginSettings {
	ranges: HighlightRange[],
	finalColor: string,
	textColor: string,
	enabled: boolean,
	treatLineBreakAsSentenceEnd: boolean,
	periodExclusionsEnabled: boolean,
	periodExclusions: string[],
}

const DEFAULT_SETTINGS: SentenceRhythmPluginSettings = {
	ranges: defaultRanges(),
	finalColor: DEFAULT_FINAL_COLOR,
	textColor: '#222222',
	enabled: false,
	treatLineBreakAsSentenceEnd: false,
	periodExclusionsEnabled: false,
	periodExclusions: DEFAULT_PERIOD_EXCLUSIONS,
}

const COLOR_VARIABLE_PREFIX = '--sentence-length-highlight-color-';
const TEXT_COLOR_VARIABLE = '--sentence-length-highlight-text-color';
const RESORT_DELAY_MS = 800;

export default class SentenceRhythmPlugin extends Plugin {
	settings: SentenceRhythmPluginSettings;
	forceViewUpdate: boolean;
	private appliedColorCount = 0;

	async onload() {
		await this.loadSettings();

		this.addCommand({
			id: 'toggle-sentence-highlighting',
			name: 'Toggle highlighting',
			callback: async () => {
				this.settings.enabled = !this.settings.enabled;
				await this.saveSettings();
				new Notice(`Sentence highlighting ${this.settings.enabled ? 'enabled' : 'disabled'}`);
			}
		});

		this.addSettingTab(new SetenceLengthSettingsTab(this.app, this));
		this.registerEditorExtension(this.createViewPlugin());
		this.updateStyles();
	}

	/** Colors for every group in highlight order: the sorted ranges followed by the final group. */
	groupColors(): string[] {
		return [...sortRanges(this.settings.ranges).map(range => range.color), this.settings.finalColor];
	}

	updateStyles() {
		const style = activeDocument.documentElement.style;
		const colors = this.groupColors();

		colors.forEach((color, index) => style.setProperty(`${COLOR_VARIABLE_PREFIX}${index}`, color));

		for (let index = colors.length; index < this.appliedColorCount; index++) {
			style.removeProperty(`${COLOR_VARIABLE_PREFIX}${index}`);
		}

		this.appliedColorCount = colors.length;
		style.setProperty(TEXT_COLOR_VARIABLE, this.settings.textColor);
	}

	onunload() {
		const style = activeDocument.documentElement.style;

		for (let index = 0; index < this.appliedColorCount; index++) {
			style.removeProperty(`${COLOR_VARIABLE_PREFIX}${index}`);
		}

		style.removeProperty(TEXT_COLOR_VARIABLE);
		activeDocument.body.classList.remove('sentence-length-highlighting-active');
	}

	async loadSettings() {
		const raw = await this.loadData() as Record<string, unknown> | null;
		this.settings = Object.assign({}, DEFAULT_SETTINGS, migrateSettings(raw));
		activeDocument.body.classList.toggle('sentence-length-highlighting-active', this.settings.enabled);
	}

	async saveSettings() {
		await this.saveData(this.settings);
		this.forceViewUpdate = true;
		activeDocument.body.classList.toggle('sentence-length-highlighting-active', this.settings.enabled);
		this.app.workspace.updateOptions();
	}

	createViewPlugin() {
		class SentenceLengthViewPlugin implements PluginValue {
			decorations: DecorationSet;

			constructor(view: EditorView, private readonly plugin: SentenceRhythmPlugin) {
				this.decorations = this.buildDecorations(view);
			}

			update(update: ViewUpdate) {

				if (update.docChanged || update.viewportChanged || this.plugin.forceViewUpdate) {
					this.decorations = this.buildDecorations(update.view);
					this.plugin.forceViewUpdate = false;
				}
			}

			buildDecorations(view: EditorView): DecorationSet {

				if (!this.plugin.settings.enabled) {
					return Decoration.none;
				}

				const builder = new RangeSetBuilder<Decoration>();
				const text = view.state.doc.toString();

				// Skip highlighting inside code blocks, comments, etc.
				const skipRanges: NumberRange[] = [];

				for (let { from, to } of view.visibleRanges) {
					syntaxTree(view.state).iterate({
						from,
						to,
						enter(node) {
							if (node.name.includes("code") || node.name.includes("comment") || node.name.includes("link") || node.name.includes("url") || node.name.includes("header")) {
								skipRanges.push({ min: node.from, max: node.to });
							}
						},
					});
				}

				const highlights = getSentenceHighlights(text, {
					enabled: this.plugin.settings.enabled,
					treatLineBreakAsSentenceEnd: this.plugin.settings.treatLineBreakAsSentenceEnd,
					periodExclusionsEnabled: this.plugin.settings.periodExclusionsEnabled,
					periodExclusions: this.plugin.settings.periodExclusions,
					ranges: this.plugin.settings.ranges,
				}, skipRanges);

				for (const highlight of highlights) {
					builder.add(highlight.start, highlight.end, Decoration.mark({
						class: highlight.className,
						attributes: {
							style: `--sentence-length-range-color: var(${COLOR_VARIABLE_PREFIX}${highlight.rangeIndex})`,
						},
					}));
				}

				return builder.finish();
			}
		}

		return ViewPlugin.define(view => new SentenceLengthViewPlugin(view, this), {
			decorations: (value: SentenceLengthViewPlugin) => value.decorations,
		});
	}
}

interface RangeRow {
	range: HighlightRange;
	inputEl: HTMLInputElement;
	prefixEl: HTMLElement;
	suffixEl: HTMLElement;
}

class SetenceLengthSettingsTab extends PluginSettingTab {
	plugin: SentenceRhythmPlugin;
	private rangesEl: HTMLElement | null = null;
	private rangeRows: RangeRow[] = [];
	private finalPrefixEl: HTMLElement | null = null;
	private finalSuffixEl: HTMLElement | null = null;
	private resortRanges: Debouncer<[], void>;

	constructor(app: App, plugin: SentenceRhythmPlugin) {
		super(app, plugin);
		this.plugin = plugin;
		this.resortRanges = debounce(() => this.sortAndRedraw(), RESORT_DELAY_MS, true);
	}

	hide(): void {
		this.resortRanges.cancel();
		this.plugin.settings.ranges = sortRanges(this.plugin.settings.ranges);
		this.plugin.updateStyles();
		this.plugin.saveSettings().catch((error: unknown) => {
			console.error("Sentence Rhythm: failed to save settings", error);
			new Notice("Sentence Rhythm: failed to save settings. Check the console for details.");
		});
	}

	display(): void {
		const { containerEl } = this;

		containerEl.empty();

		new Setting(containerEl)
			.setName('Enable highlighting')
			.setDesc('You can also toggle on and off from the command palette')
			.addToggle(toggle => toggle
				.setValue(this.plugin.settings.enabled) // Set the initial state of the toggle from loaded settings
				.onChange(async (value) => { // This function runs whenever the toggle is changed
					this.plugin.settings.enabled = value;
					await this.plugin.saveSettings();
				}));

		new Setting(containerEl)
			.setName('Ranges')
			.setHeading();

		this.rangesEl = containerEl.createDiv({ cls: 'sentence-length-ranges' });
		this.renderRanges();

		const rangeButtonsEl = containerEl.createDiv({ cls: 'sentence-length-range-buttons' });

		new ButtonComponent(rangeButtonsEl)
			.setButtonText('Add range')
			.setCta()
			.onClick(async () => {
				const ranges = sortRanges(this.plugin.settings.ranges);
				ranges.push(newRange(ranges));
				await this.applyRanges(ranges);
			});

		new ButtonComponent(rangeButtonsEl)
			.setButtonText('Reset to default')
			.onClick(async () => {
				this.plugin.settings.finalColor = DEFAULT_FINAL_COLOR;
				await this.applyRanges(defaultRanges());
			});

		new Setting(containerEl)
			.setName('Text color')
			.setDesc(`(Default: ${DEFAULT_SETTINGS.textColor})`)
			.addColorPicker(cp => cp
				.setValue(this.plugin.settings.textColor)
				.onChange(async (value) => {
					this.plugin.settings.textColor = value;
					this.plugin.updateStyles();
					await this.plugin.saveSettings();
				}));

		new Setting(containerEl).setName('Advanced').setHeading();

		new Setting(containerEl)
			.setName('Treat line break as sentence boundary')
			.setDesc('Disabled by default. When disabled lines require a distinct end-of-sentence punctuation character to be highlighted')
			.addToggle(toggle => toggle
				.setValue(this.plugin.settings.treatLineBreakAsSentenceEnd)
				.onChange(async (value) => {
					this.plugin.settings.treatLineBreakAsSentenceEnd = value;
					await this.plugin.saveSettings();
				}));

		new Setting(containerEl)
			.setName('Exclusions')
			.setDesc('Words that should not be treated as a sentence boundary. For example "Mrs."')
			.setHeading();

		new Setting(containerEl)
			.setName('Enable exclusions')
			.addToggle(toggle => toggle
				.setValue(this.plugin.settings.periodExclusionsEnabled)
				.onChange(async (value) => {
					this.plugin.settings.periodExclusionsEnabled = value;
					await this.plugin.saveSettings();
				}));

		new Setting(containerEl)
			.setName('Exclusions')
			.setDesc('One word per line, without the trailing period. Matching is case sensitive.')
			.addTextArea(text => text
				.setValue(formatPeriodExclusions(this.plugin.settings.periodExclusions))
				.then(textArea => {
					textArea.inputEl.addClass('sentence-length-period-exclusions');
				})
				.onChange(async (value) => {
					this.plugin.settings.periodExclusions = parsePeriodExclusions(value);
					await this.plugin.saveSettings();
				}));
	}

	private async applyRanges(ranges: HighlightRange[]) {
		this.resortRanges.cancel();
		this.plugin.settings.ranges = sortRanges(ranges);
		this.plugin.updateStyles();
		this.renderRanges();
		await this.plugin.saveSettings();
	}

	private renderRanges(focusRange?: HighlightRange) {
		const rangesEl = this.rangesEl;

		if (!rangesEl) {
			return;
		}

		rangesEl.empty();
		this.rangeRows = [];

		for (const range of this.plugin.settings.ranges) {
			const setting = new Setting(rangesEl).setClass('sentence-length-range-row');
			let inputEl: HTMLInputElement | null = null;

			setting.addColorPicker(cp => cp
				.setValue(range.color)
				.onChange(async (value) => {
					range.color = value;
					this.plugin.updateStyles();
					await this.plugin.saveSettings();
				}));

			const prefixEl = setting.controlEl.createSpan({ cls: 'sentence-length-range-prefix' });

			setting.addText(text => {
				inputEl = text.inputEl;
				text.inputEl.type = 'number';
				text.inputEl.min = '1';
				text.inputEl.step = '1';
				text.inputEl.addClass('sentence-length-range-input');
				text.setValue(String(range.maxWords))
					.onChange(async (value) => {
						const maxWords = parseMaxWords(value);

						if (maxWords === null) {
							return;
						}

						range.maxWords = maxWords;
						this.refreshLabels();
						this.plugin.updateStyles();
						await this.plugin.saveSettings();
						this.resortRanges();
					});
				text.inputEl.addEventListener('blur', () => {
					if (!this.isSorted()) {
						this.resortRanges.cancel();
						this.sortAndRedraw();
					}
				});
			});

			const suffixEl = setting.controlEl.createSpan({ cls: 'sentence-length-range-suffix' });

			setting.addExtraButton(button => button
				.setIcon('trash')
				.setTooltip('Delete range')
				.then(extra => extra.extraSettingsEl.addClass('sentence-length-range-delete'))
				.onClick(async () => {
					await this.applyRanges(this.plugin.settings.ranges.filter(candidate => candidate !== range));
				}));

			if (inputEl) {
				this.rangeRows.push({ range, inputEl, prefixEl, suffixEl });
			}
		}

		const finalSetting = new Setting(rangesEl).setClass('sentence-length-range-row');
		finalSetting.addColorPicker(cp => cp
			.setValue(this.plugin.settings.finalColor)
			.onChange(async (value) => {
				this.plugin.settings.finalColor = value;
				this.plugin.updateStyles();
				await this.plugin.saveSettings();
			}));
		this.finalPrefixEl = finalSetting.controlEl.createSpan({ cls: 'sentence-length-range-prefix' });
		this.finalSuffixEl = finalSetting.controlEl.createSpan({ cls: 'sentence-length-range-suffix sentence-length-range-final-suffix' });
		finalSetting.controlEl.createDiv({ cls: 'sentence-length-range-button-spacer' });

		this.refreshLabels();

		if (focusRange) {
			const row = this.rangeRows.find(candidate => candidate.range === focusRange);

			if (row) {
				row.inputEl.focus();
			}
		}
	}

	private refreshLabels() {
		const ranges = this.plugin.settings.ranges;
		this.rangeRows.forEach((row, index) => {
			const labels = rangeRowLabels(index, ranges);
			row.prefixEl.setText(labels.prefix);
			row.suffixEl.setText(labels.suffix);
			row.prefixEl.toggleClass('is-empty', labels.empty);
			row.suffixEl.toggleClass('is-empty', labels.empty);
			row.inputEl.toggleClass('is-empty', labels.empty);
			row.inputEl.title = labels.empty ? 'No sentences fall in this range' : '';
		});

		if (this.finalPrefixEl && this.finalSuffixEl) {
			const maxes = ranges.map(range => range.maxWords);
			const last = maxes.length > 0 ? Math.max(...maxes) : 0;
			const labels = finalRangeRowLabels([{ maxWords: last, color: '' }]);
			this.finalPrefixEl.setText(labels.prefix);
			this.finalSuffixEl.setText(labels.suffix);
		}
	}

	private isSorted(): boolean {
		const ranges = this.plugin.settings.ranges;
		return sortRanges(ranges).every((range, index) => range === ranges[index]);
	}

	private sortAndRedraw() {
		if (this.isSorted()) {
			return;
		}

		const focused = this.rangeRows.find(row => row.inputEl === activeDocument.activeElement)?.range;
		this.plugin.settings.ranges = sortRanges(this.plugin.settings.ranges);
		this.plugin.updateStyles();
		this.renderRanges(focused);
	}
}
