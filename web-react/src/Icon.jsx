import { createElement, Fragment } from 'react';

// 앱의 SVG 아이콘(문자열 상수)을 진짜 React 요소로 바꿔서 그림. 한 번 바꾼 결과는 캐시.
const cache = new Map();
const ATTR = {
  class: 'className',
  'stroke-width': 'strokeWidth',
  'stroke-linecap': 'strokeLinecap',
  'stroke-linejoin': 'strokeLinejoin',
  'fill-rule': 'fillRule',
  'clip-rule': 'clipRule',
  'stroke-miterlimit': 'strokeMiterlimit',
  'xmlns:xlink': 'xmlnsXlink',
  'xlink:href': 'xlinkHref',
  viewbox: 'viewBox',
};
const styleObj = s =>
  Object.fromEntries(
    s
      .split(';')
      .map(x => x.trim())
      .filter(Boolean)
      .map(x => {
        const i = x.indexOf(':');
        return [
          x
            .slice(0, i)
            .trim()
            .replace(/-([a-z])/g, (_, c) => c.toUpperCase()),
          x.slice(i + 1).trim(),
        ];
      }),
  );
function toEl(node, key) {
  if (node.nodeType === 3) return node.textContent;
  if (node.nodeType !== 1) return null;
  const props = { key };
  for (const a of node.attributes) props[ATTR[a.name] || a.name] = a.name === 'style' ? styleObj(a.value) : a.value;
  const kids = [...node.childNodes].map((c, i) => toEl(c, i)).filter(x => x !== null);
  return createElement(
    node.tagName === 'svg' || node.namespaceURI === 'http://www.w3.org/2000/svg' ? node.localName : node.tagName.toLowerCase(),
    props,
    ...kids,
  );
}
export function Icon({ svg }) {
  if (!svg) return null;
  if (!cache.has(svg)) {
    const doc = new DOMParser().parseFromString(`<div>${svg}</div>`, 'text/html');
    cache.set(
      svg,
      [...doc.body.firstChild.childNodes].map((n, i) => toEl(n, i)),
    );
  }
  return createElement(Fragment, null, ...cache.get(svg));
}
