// A site plugin that fails the build when a page is missing from the menu. sidebars.js lists
// every page by hand, so the order a reader sees is the one written there; a page added to
// docs/ and not to it would otherwise be built but reachable from nowhere, with no track number.
//
// It asks Docusaurus which menu each page landed in, rather than working out page ids itself.
// Released versions are checked too: scripts/versions.mjs makes their menus. docs/README.md is
// left out, since the site draws its front page in its place and that page has no menu.
module.exports = function sidebarComplete() {
  return {
    name: 'honeycrisp-sidebar-complete',
    allContentLoaded({ allContent }) {
      const missing = allContent['docusaurus-plugin-content-docs'].default.loadedVersions
        .flatMap((version) => version.docs)
        .filter((doc) => !doc.sidebar && doc.id !== 'README')
        .map((doc) => doc.source.replace('@site/../', ''));
      if (missing.length > 0) {
        throw new Error(
          `honeycrisp: these pages are in no menu; add each to docs-site/sidebars.js where a reader would look for it:\n  ${missing.join('\n  ')}`,
        );
      }
    },
  };
};
