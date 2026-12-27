import React from 'react';
import DefaultNavbarItem from '@theme/NavbarItem/DefaultNavbarItem';
import { frontOf, useTracks, useVersion } from './tracks';

// "What's new" in the header: the list, on the front page, of the pages this release changed.
// It's there only when the release tags say some did.
export default function NewsLink(props) {
  const version = useVersion();
  const { pages } = useTracks(version.name);
  if (!Object.values(pages).some(({ mark }) => mark)) {
    return null;
  }
  return <DefaultNavbarItem {...props} label="What's new" to={`${frontOf(version).path}#new`} isActive={() => false} />;
}
