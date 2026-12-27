import React from 'react';
import ComponentTypes from '@theme-original/NavbarItem/ComponentTypes';
import NewsLink from '../../components/NewsLink';
import PartLink from '../../components/PartLink';
import VersionMenu from '../../components/VersionMenu';

// The header's own kinds of item, beside Docusaurus's: a part of the docs, what's new, and the
// version menu. In the menu a phone opens, each item is one of a list.
function NavVersion({ mobile }) {
  return mobile ? (
    <li className="menu__list-item menu__list-item--version">
      <VersionMenu before="Docs for " />
    </li>
  ) : (
    <VersionMenu />
  );
}

export default {
  ...ComponentTypes,
  'custom-part': PartLink,
  'custom-news': NewsLink,
  'custom-version': NavVersion,
};
