import { usePluginData } from '@docusaurus/useGlobalData';
import { useActiveDocContext, useLatestVersion } from '@docusaurus/plugin-content-docs/client';

// The version of the docs being read. The docs start at the site's root, so every address is
// in one; the search and a missing page are in the newest.
export function useVersion() {
  const { activeVersion } = useActiveDocContext(undefined);
  const latest = useLatestVersion(undefined);
  return activeVersion ?? latest;
}

// The front page of a version.
export const frontOf = (version) => version.docs.find((doc) => doc.id === version.mainDocId);

// The track list of a version, by its name, or of the one being read: how many pages, the
// groups in order, and each page's number, minutes, address and so on (src/plugins/tracks.js).
// These hooks read the address, not the page, so they also work in the header and in the menu
// a phone opens, which are drawn outside the page.
export function useTracks(name) {
  const all = usePluginData('honeycrisp-tracks');
  const reading = useVersion().name;
  return all[name ?? reading] ?? { total: 0, groups: [], pages: {} };
}
