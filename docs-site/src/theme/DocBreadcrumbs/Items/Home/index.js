import React from 'react';
import Link from '@docusaurus/Link';
import { frontOf, useVersion } from '../../../../components/tracks';

// The first step in the trail: the front page, in your version.
export default function HomeBreadcrumbItem() {
  return (
    <li className="breadcrumbs__item">
      <Link className="breadcrumbs__link" to={frontOf(useVersion()).path}>
        Docs
      </Link>
    </li>
  );
}
