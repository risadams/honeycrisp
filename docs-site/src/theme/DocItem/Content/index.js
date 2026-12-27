import React from 'react';
import clsx from 'clsx';
import { useDoc } from '@docusaurus/plugin-content-docs/client';
import Heading from '@theme/Heading';
import MDXContent from '@theme/MDXContent';

// A page's words. Every page in docs/ has its title in the Markdown. The folder a page is in
// says what kind it is, and src/css/custom.css sets a walkthrough's steps apart.
export default function DocItemContent({ children }) {
  const { contentTitle, metadata } = useDoc();
  const kind = metadata.id.includes('/') ? metadata.id.split('/')[0] : 'start';
  return (
    <div className={clsx('theme-doc-markdown markdown', `markdown--${kind}`)}>
      {contentTitle === undefined && <Heading as="h1">{metadata.title}</Heading>}
      <MDXContent>{children}</MDXContent>
    </div>
  );
}
