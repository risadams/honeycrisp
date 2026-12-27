// A site plugin that numbers and times the pages, for the menu, the front page, the dock along
// the bottom and the search. For each version it gives every page in the menu its track number,
// its minutes, the group it's in, its address, what it's about, and what the release tags say
// about when it changed (src/tracks.js). Pages read it with usePluginData('honeycrisp-tracks'),
// through src/components/tracks.js.
const fs = require('fs');
const path = require('path');
const { changeOf, lede, minutes, trackList } = require('../tracks');

module.exports = function tracks({ siteDir }) {
  return {
    name: 'honeycrisp-tracks',
    allContentLoaded({ allContent, actions }) {
      let info = null;
      try {
        info = JSON.parse(fs.readFileSync(path.join(siteDir, 'versions-info.json'), 'utf8'));
      } catch {
        // No release tags, so nothing to say about changes.
      }
      const versions = {};
      for (const version of allContent['docusaurus-plugin-content-docs'].default.loadedVersions) {
        const docs = new Map(version.docs.map((doc) => [doc.id, doc]));
        const name = version.versionName === 'current' ? 'next' : version.versionName;
        const pages = {};
        const groups = [];
        trackList(version.sidebars.mainSidebar)
          .filter(({ id }) => docs.has(id))
          .forEach(({ id, label, part }, at) => {
            const doc = docs.get(id);
            const words = fs.readFileSync(path.resolve(siteDir, doc.source.replace(/^@site\//, '')), 'utf8');
            pages[id] = {
              no: String(at + 1).padStart(2, '0'),
              min: minutes(words),
              label: label ?? doc.title,
              title: doc.title,
              about: lede(words) || doc.description,
              path: doc.permalink,
              part,
              ...changeOf(info, name, `${id}.md`),
            };
            if (groups.at(-1)?.label !== part) {
              groups.push({ label: part, pages: [] });
            }
            groups.at(-1).pages.push(id);
          });
        versions[version.versionName] = { total: Object.keys(pages).length, groups, pages };
      }
      actions.setGlobalData(versions);
    },
  };
};
