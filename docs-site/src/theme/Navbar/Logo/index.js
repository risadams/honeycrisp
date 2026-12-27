import React from 'react';
import Link from '@docusaurus/Link';
import useBaseUrl from '@docusaurus/useBaseUrl';
import { frontOf, useVersion } from '../../../components/tracks';

// The mark and the name, which lead to the front page of the version being read.
export default function NavbarLogo() {
  const front = frontOf(useVersion());
  return (
    <Link className="navbar__brand" to={front.path} aria-label="Honeycrisp docs, the front page">
      <img className="navbar__logo" src={useBaseUrl('/img/mark.svg')} alt="" width="30" height="30" />
      <span className="brand__name">
        Honey<em>crisp</em>
      </span>
      <span className="hand brand__docs">docs</span>
    </Link>
  );
}
