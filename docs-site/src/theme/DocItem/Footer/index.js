import React from 'react';
import Link from '@docusaurus/Link';
import useDocusaurusContext from '@docusaurus/useDocusaurusContext';
import { useDoc } from '@docusaurus/plugin-content-docs/client';
import { useTracks } from '../../../components/tracks';

// The foot of a page: which release last changed it, so someone coming back knows whether to
// read it again, and the way to mend it. A released version's pages can't change, so its newest
// one leads to the page on main, and says where the fix will show.
export default function DocItemFooter() {
  const { id, editUrl } = useDoc().metadata;
  const { newest } = useDocusaurusContext().siteConfig.customFields;
  const changed = useTracks().pages[id]?.changed;
  if (!editUrl && !changed) {
    return null;
  }
  return (
    <footer className="mend">
      {changed && <p className="meta last-changed">{changed}</p>}
      {editUrl && (
        <p>
          Something wrong or missing? <Link to={editUrl}>Edit this page</Link>.
          {newest && ' A fix shows in Next first, then in the next release.'}
        </p>
      )}
    </footer>
  );
}
