# Sentence Rhythm Plugin for Obsidian

Inspired by [Gary Provost's advice on varying sentence length](https://www.aerogrammestudio.com/2014/08/05/this-sentence-has-five-words/), this plugin toggle colored highlights on and off to quickly see sentence length variety in your writing. 

![Screenshot](assets/screenshot.png)

## Installation

Install via the [Obsidian Plugins Directory](https://community.obsidian.md/plugins/sentence-rhythm)

## How to use

Once the plugin is installed you can toggle the highlighting on and off from the command palette or plugin settings. 

## Customization

From the plugin settings you can choose how many length ranges to use, the maximum number of words in each range, and the color for each. Sentences longer than the last range fall into a final group that has its own color. Use **Add range** to add a group and **Reset to default** to go back to the original five groups.

Settings from earlier versions are migrated automatically.

### Advanced customization

When active, the plugin applies the following CSS classes to each sentence depending on its length, which can be customized in your user stylesheet.

* `.sentence-length-range` on every highlighted sentence
* `.sentence-length-range-0`, `.sentence-length-range-1`, `.sentence-length-range-2`, … where `0` is the shortest range and the highest number is the final group

When exactly five groups are configured (four ranges plus the final group) the original classes are also applied, for backwards compatibility:

* .sentence-length-xs
* .sentence-length-sm
* .sentence-length-md
* .sentence-length-lg
* .sentence-length-xl
