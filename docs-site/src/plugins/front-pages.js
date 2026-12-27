// A site plugin that answers at /next/ as well as /next, and the same for each older version.
// The site's addresses have no slash at the end, and GitHub Pages serves /next from next.html.
// But next/ is a folder too, and people type or have saved the address with the slash, which is
// a 404 unless the folder has an index.html. Its canonical address, for search engines, is
// still the one without. The newest version's front page is the site's own index.html already.
const fs = require('fs');
const path = require('path');

module.exports = function frontPages() {
  return {
    name: 'honeycrisp-front-pages',
    async postBuild({ outDir, plugins, baseUrl }) {
      const sets = plugins.filter(({ name }) => name === 'docusaurus-plugin-content-docs');
      for (const { path: address } of sets.flatMap(({ content }) => content.loadedVersions)) {
        // Files don't have the site's own folder in them.
        const front = address.slice(baseUrl.length - 1).replace(/\/$/, '');
        if (front) {
          fs.copyFileSync(path.join(outDir, `${front}.html`), path.join(outDir, front, 'index.html'));
        }
      }
    },
  };
};
