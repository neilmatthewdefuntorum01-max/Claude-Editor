// Maliit na kapalit ng React + react-three-fiber: sabay-sabay (sync) na inilalagay ang JSX ng kit sa mga Three.js object.
import * as THREE from 'three';

export const Fragment = 'fragment';
export const createElement = (type, props, ...children) => ({ type, key: props?.key, props: { ...props, ...(children.length && { children }) } });

let hooks; // {list, i} ng component na kasalukuyang tumatakbo
export function useMemo(make, deps = []) {
  const old = hooks.list[hooks.i];
  const keep = old && old.deps.length === deps.length && old.deps.every((d, n) => Object.is(d, deps[n]));
  if (!keep) hooks.list[hooks.i] = { deps, value: make() };
  return hooks.list[hooks.i++].value;
}
export default { createElement, Fragment, useMemo };

const className = (tag) => tag[0].toUpperCase() + tag.slice(1);
function apply(obj, props) {
  for (const [k, v] of Object.entries(props)) {
    if (k === 'children' || k === 'args' || k === 'object' || k === 'key' || v === undefined) continue;
    const at = obj[k];
    if (k === 'layers') at.set(v);
    else if (Array.isArray(v) && at?.set) at.set(...v);
    else if (k === 'scale' && typeof v === 'number') at.setScalar(v);
    else if (k === 'quaternion') at.copy(v);
    else if (at?.isColor) at.set(v);
    else obj[k] = v;
  }
}
function* flat(children, path = '') {
  for (const [i, c] of children.entries()) {
    if (c == null || typeof c === 'boolean') continue;
    if (Array.isArray(c)) yield* flat(c, `${path}${i}/`);
    else yield [`${path}${c.key ?? i}`, c];
  }
}

/** Ina-update ang mga anak ng `parent` para tumugma sa `children`. Nilalaktawan ang element na eksaktong pareho pa rin. */
export function render(parent, nodes, children) {
  const seen = new Set();
  for (const [id, el] of flat(children)) {
    seen.add(id);
    let n = nodes.get(id);
    if (n && n.el === el) continue;
    if (n && n.el.type !== el.type) { drop(n); n = null; }
    if (!n) nodes.set(id, (n = { kids: new Map(), hooks: [] }));
    n.el = el;
    if (typeof el.type === 'function') {
      const outer = hooks;
      hooks = { list: n.hooks, i: 0 };
      let out;
      try { out = el.type(el.props); } finally { hooks = outer; }
      render(parent, n.kids, [out]);
    } else if (el.type === Fragment) render(parent, n.kids, el.props.children || []);
    else if (/(Geometry|Material)$/.test(el.type)) {
      if (!n.obj) parent[/Geometry$/.test(el.type) ? 'geometry' : 'material'] = n.obj = new THREE[className(el.type)](...(el.props.args || []));
    } else {
      if (!n.obj) parent.add((n.obj = el.type === 'primitive' ? el.props.object : new THREE[className(el.type)](...(el.props.args || []))));
      apply(n.obj, el.props);
      render(n.obj, n.kids, el.props.children || []);
    }
  }
  for (const [id, n] of nodes) if (!seen.has(id)) { drop(n); nodes.delete(id); }
}
function drop(n) {
  if (n.obj?.isObject3D) n.obj.removeFromParent();
  else for (const k of n.kids.values()) drop(k);
}
