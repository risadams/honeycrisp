// A remark plugin for the docs site: says what each picture in a page is, so that the styles
// don't have to read it from an address. A page writes a picture twice, as GitHub wants it:
//
//   ![The panel](../img/panel-light.webp#gh-light-mode-only)
//   ![The panel](../img/panel-dark.webp#gh-dark-mode-only)
//
// By the time a page is drawn, the address may be gone: the build puts a small picture into
// the page itself, and what is left of its name is nothing. So this gives each picture a class
// for its kind (the panel, the Settings window, the taskbar, a tray icon) and one for the theme
// it belongs to, and sets its size to the size it was taken at.
//
// It runs after Docusaurus has turned the picture into an <img> and measured the file.

// scripts/screenshots.mjs takes a picture at one and a half times the size it's shown at.
const scale = 1.5;
const named = /([\w-]+)-(light|dark)\.(webp|svg)\b/;

function kindOf(name) {
  if (name.startsWith('tray-')) {
    return 'tray';
  }
  if (name.startsWith('taskbar')) {
    return 'taskbar';
  }
  return name.startsWith('settings') ? 'settings' : 'panel';
}

// What to call a picture, from the file it was read from. Null for a file that isn't one of
// the docs' own pictures.
function describe(file) {
  const found = named.exec(file);
  if (!found) {
    return null;
  }
  const [, name, theme, type] = found;
  return { kind: kindOf(name), theme, drawn: type === 'svg' };
}

const text = (attribute) => (typeof attribute?.value === 'string' ? attribute.value : attribute?.value?.value);

function label(node) {
  const attribute = (name) => node.attributes.find((one) => one.type === 'mdxJsxAttribute' && one.name === name);
  const picture = describe(text(attribute('src')) || '');
  if (!picture) {
    return;
  }
  node.attributes.push({
    type: 'mdxJsxAttribute',
    name: 'className',
    value: `shot shot--${picture.kind} only-${picture.theme}`,
  });
  if (picture.drawn) {
    return;
  }
  for (const side of ['width', 'height']) {
    const size = attribute(side);
    if (size && Number(size.value) > 0) {
      size.value = String(Math.round(Number(size.value) / scale));
    }
  }
}

function walk(node) {
  if ((node.type === 'mdxJsxTextElement' || node.type === 'mdxJsxFlowElement') && node.name === 'img') {
    label(node);
  }
  for (const child of node.children || []) {
    walk(child);
  }
}

module.exports = function pictures() {
  return walk;
};
module.exports.describe = describe;
