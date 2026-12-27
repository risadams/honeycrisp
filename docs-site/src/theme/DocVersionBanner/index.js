import React from 'react';
import Link from '@docusaurus/Link';
import {
  useActivePlugin,
  useDocsPreferredVersion,
  useDocsVersion,
  useDocVersionSuggestions,
} from '@docusaurus/plugin-content-docs/client';

// What to know when the page isn't the newest release's: which it is, and the way to the same
// page there. A page the newest release doesn't have leads to the front of its docs.
function Banner({ version, label }) {
  const { pluginId } = useActivePlugin({ failfast: true });
  const { savePreferredVersionName } = useDocsPreferredVersion(pluginId);
  const { latestDocSuggestion, latestVersionSuggestion: newest } = useDocVersionSuggestions(pluginId);
  const page = latestDocSuggestion ?? newest.docs.find((doc) => doc.id === newest.mainDocId);
  return (
    <aside className="version-note" aria-label="About this version">
      <span className="meta">{version === 'current' ? 'Not released yet' : 'An older version'}</span>
      <p>
        {version === 'current'
          ? 'These are the docs for what comes next. Some of this isn’t in a release you can run. '
          : `You’re reading the docs for ${label}, as they shipped with it. `}
        <Link to={page.path} onClick={() => savePreferredVersionName(newest.name)}>
          {latestDocSuggestion ? 'Read this page' : 'Read the docs'} for {newest.label}
        </Link>
      </p>
    </aside>
  );
}

export default function DocVersionBanner() {
  const { banner, version, label } = useDocsVersion();
  return banner ? <Banner version={version} label={label} /> : null;
}
