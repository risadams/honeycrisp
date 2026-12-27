import React from 'react';
import Link from '@docusaurus/Link';
import { PageMetadata } from '@docusaurus/theme-common';
import { IdleDock } from '../../../components/Dock';
import { frontOf, useTracks, useVersion } from '../../../components/tracks';

// The page for an address that leads nowhere, in place of Docusaurus's, which asks the reader to
// tell the site's owner. It sets its own title, since a missing page is drawn by the docs'
// layout, which gives it none.
export default function NotFoundContent() {
  const version = useVersion();
  const tracks = useTracks(version.name);
  return (
    <>
      <main className="lost wide">
        <PageMetadata title="Page not found" />
        <span className="hand">skipped a groove</span>
        <h1>
          That page isn’t <em>on this record.</em>
        </h1>
        <p className="lede">
          Nothing is at this address. It may have moved, or it may belong to another version of the docs.
        </p>
        <p className="lost__ways">
          <Link className="button" to="/search">
            Search the docs
          </Link>
          <Link className="button button--quiet" to={frontOf(version).path}>
            All the docs
          </Link>
        </p>
        <p className="small soft">
          Did a link in these docs lead you here?{' '}
          <Link to="https://github.com/risadams/honeycrisp/issues/new?title=Broken+link+in+the+docs">Say which one</Link>,
          and it will be mended.
        </p>
      </main>
      <IdleDock tracks={tracks} />
    </>
  );
}
