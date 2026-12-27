// A remark plugin for the docs site: the notes that GitHub draws as alerts become notes in the
// margin here. A page writes
//
//   > [!TIP]
//   > The line under the seek bar says "Favorites · shuffled".
//
// which GitHub shows with its own label. Here the quote becomes an <aside> with a label in the
// site's own words, and src/css/custom.css gives each kind its colour. The label always says
// what kind of note it is, so the colour is never the only sign.
const labels = {
  NOTE: 'good to know',
  TIP: 'that worked if you see this',
  IMPORTANT: 'why it works this way',
  WARNING: 'careful: this is easy to miss',
  CAUTION: "stop: this can't be undone",
};
const opening = /^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\][ \t]*\n?/;

function walk(node) {
  for (const child of node.children || []) {
    walk(child);
  }
  if (node.type !== 'blockquote') {
    return;
  }
  const first = node.children[0];
  const text = first?.type === 'paragraph' ? first.children[0] : null;
  const found = text?.type === 'text' ? opening.exec(text.value) : null;
  if (!found) {
    return;
  }
  text.value = text.value.slice(found[0].length);
  if (text.value === '') {
    first.children.shift();
    if (first.children[0]?.type === 'break') {
      first.children.shift();
    }
  }
  if (first.children.length === 0) {
    node.children.shift();
  }
  node.data = { hName: 'aside', hProperties: { className: ['aside', `aside--${found[1].toLowerCase()}`] } };
  node.children.unshift({
    type: 'paragraph',
    data: { hProperties: { className: ['aside__title'] } },
    children: [{ type: 'text', value: labels[found[1]] }],
  });
}

module.exports = function asides() {
  return walk;
};
module.exports.labels = labels;
