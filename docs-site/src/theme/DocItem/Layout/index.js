import React from 'react';
import clsx from 'clsx';
import { useWindowSize } from '@docusaurus/theme-common';
import { useDoc } from '@docusaurus/plugin-content-docs/client';
import ContentVisibility from '@theme/ContentVisibility';
import DocBreadcrumbs from '@theme/DocBreadcrumbs';
import DocItemContent from '@theme/DocItem/Content';
import DocItemFooter from '@theme/DocItem/Footer';
import DocItemTOCMobile from '@theme/DocItem/TOC/Mobile';
import DocVersionBanner from '@theme/DocVersionBanner';
import TOC from '@theme/TOC';
import Bars from '../../../components/Bars';
import Dock from '../../../components/Dock';
import Front from '../../../components/Front';
import { useTracks } from '../../../components/tracks';

// docs/README.md is the front page, which is laid out by itself.
export default function DocItemLayout({ children }) {
  return useDoc().metadata.id === 'README' ? <Front /> : <Page>{children}</Page>;
}

// The line above a page's title: which track it is, how long it takes, and whether this
// release changed it.
function TrackLine({ page }) {
  if (!page) {
    return null;
  }
  const how = page.changed?.startsWith('New') ? 'New' : 'Changed';
  return (
    <p className="track-line">
      <Bars />
      <span className="meta">
        Track {page.no} · {page.min} min
      </span>
      {page.mark && (
        <b className="mark">
          {how} in {page.mark}
        </b>
      )}
    </p>
  );
}

// A page of the docs: the article, and what's on it down the right. On a phone or a tablet
// the contents fold up above the article instead. The dock along the bottom takes the place of
// the links to the page before and the page after.
function Page({ children }) {
  const { metadata, frontMatter, toc } = useDoc();
  const size = useWindowSize();
  const tracks = useTracks();
  const page = tracks.pages[metadata.id];
  const contents = !frontMatter.hide_table_of_contents && toc.length > 0;
  return (
    <>
      <div className={clsx('page', contents && 'page--contents')}>
        <div className="page__body">
          <ContentVisibility metadata={metadata} />
          <DocVersionBanner />
          <article>
            <DocBreadcrumbs />
            <TrackLine page={page} />
            {contents && size !== 'desktop' && <DocItemTOCMobile />}
            <DocItemContent>{children}</DocItemContent>
            <DocItemFooter />
          </article>
        </div>
        {contents && size !== 'mobile' && (
          <nav className="contents" aria-labelledby="contents-title">
            <p className="hand" id="contents-title">
              on this page
            </p>
            <TOC
              toc={toc}
              minHeadingLevel={frontMatter.toc_min_heading_level}
              maxHeadingLevel={frontMatter.toc_max_heading_level}
            />
          </nav>
        )}
      </div>
      <Dock page={page} total={tracks.total} previous={metadata.previous} next={metadata.next} />
    </>
  );
}
