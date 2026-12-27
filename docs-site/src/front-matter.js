// Front matter the pages don't write themselves, added as each is read. The docs are plain
// Markdown, for GitHub, where front matter would show as a table above the title.
//
// Every page gets its description from the paragraph under its title. docs/README.md, in each
// version, is the front page: the site draws that itself (src/components/Front.js), with no
// menu beside it, and what the file says is for a reader on GitHub.
const path = require('path');
const { lede } = require('./tracks');

const site = path.resolve(__dirname, '..');
const docs = path.resolve(site, '..', 'docs');
const versioned = path.join(site, 'versioned_docs');

module.exports = async function parseFrontMatter(params) {
  const result = await params.defaultParseFrontMatter(params);
  const folder = path.dirname(params.filePath);
  const front =
    path.basename(params.filePath) === 'README.md' && (folder === docs || path.dirname(folder) === versioned);
  if (front) {
    Object.assign(result.frontMatter, {
      title: 'All the docs',
      description: 'How to use Honeycrisp, which puts Apple Music on the Windows taskbar: getting it, short walkthroughs, and a page for every part.',
      displayed_sidebar: null,
      hide_table_of_contents: true,
    });
  } else if (!result.frontMatter.description) {
    const about = lede(result.content);
    if (about) {
      result.frontMatter.description = about;
    }
  }
  return result;
};
