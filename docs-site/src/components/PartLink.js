import React from 'react';
import DefaultNavbarItem from '@theme/NavbarItem/DefaultNavbarItem';
import { useActiveDocContext, useLayoutDoc } from '@docusaurus/plugin-content-docs/client';

// A link in the header to one part of the docs. It leads to the part's first page in the
// version being read, and is lit on every page of the part. Docusaurus's own link to a page
// would be lit on every page of the menu, and the docs have one menu.
export default function PartLink({ docId, folder, label, ...props }) {
  const { activeDoc } = useActiveDocContext(undefined);
  const doc = useLayoutDoc(docId, undefined);
  if (!doc) {
    return null;
  }
  const lit = Boolean(activeDoc?.id.startsWith(`${folder}/`));
  return <DefaultNavbarItem {...props} label={label} to={doc.path} isActive={() => lit} />;
}
