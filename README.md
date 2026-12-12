# Sentence Rhythm Plugin for Obsidian

Inspired by [Gary Provost's advice on varying sentence length](https://www.aerogrammestudio.com/2014/08/05/this-sentence-has-five-words/), this plugin toggle colored highlights on and off to quickly see sentence length variety in your writing. 

![Screenshot](assets/screenshot.png)

## Installation

Install via the [Obsidian Plugins Directory](https://community.obsidian.md/plugins/sentence-rhythm)

## How to use

Once the plugin is installed you can toggle the highlighting on and off from the command palette or plugin settings. 

## Customization

### Advanced customization

When active, the plugin applies the following CSS classes to each sentence depending on its length, which can be customized in your user stylesheet.

* `.sentence-length-range` on every highlighted sentence
* `.sentence-length-range-0`, `.sentence-length-range-1`, `.sentence-length-range-2`, … where `0` is the shortest range and the highest number is the final group

For backwards compatibility with the original version of this plugin, when exactly five groups are configured, the following class names are also applied:

* `.sentence-length-xs`
* `.sentence-length-sm`
* `.sentence-length-md`
* `.sentence-length-lg`
* `.sentence-length-xl`
