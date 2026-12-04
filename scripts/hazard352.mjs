// v352: the page's script is sent as several parts (lib/static124.js splitPage352). Classic scripts share one global scope,
// but a function declared in a LATER part isn't defined yet while an earlier part runs its top-level code. This finds every
// name an earlier part uses at load time (top-level code, immediately-run functions, callbacks of forEach/map/… run at once)
// that is a function declared only in a later part. Names read through `typeof` are fine (they don't throw).
import * as acorn from "acorn";
const NOW = new Set(["forEach", "map", "filter", "some", "every", "reduce", "reduceRight", "find", "findIndex", "findLast", "flatMap", "sort", "replace", "replaceAll", "call", "apply", "from"]);
function loadRefs(ast) {
  const decl = new Set(), refs = new Map();
  const add = (n, at) => { if (!refs.has(n)) refs.set(n, at); };
  const visit = (node, live) => {
    if (!node || typeof node.type !== "string") return;
    switch (node.type) {
      case "FunctionDeclaration": return;   // its body runs later
      case "FunctionExpression": case "ArrowFunctionExpression": if (!live) return; return visit(node.body, false);
      case "UnaryExpression": if (node.operator === "typeof" && node.argument.type === "Identifier") return; break;
      case "Identifier": add(node.name, node.start); return;
      case "MemberExpression": visit(node.object, false); if (node.computed) visit(node.property, false); return;
      case "Property": if (node.computed) visit(node.key, false); visit(node.value, false); return;
      case "CallExpression": case "NewExpression": {
        const c = node.callee; const iife = c.type === "FunctionExpression" || c.type === "ArrowFunctionExpression";
        visit(c, iife); const now = c.type === "MemberExpression" && !c.computed && NOW.has(c.property.name);
        for (const a of node.arguments) visit(a, now && (a.type === "FunctionExpression" || a.type === "ArrowFunctionExpression"));
        return;
      }
      case "ClassDeclaration": case "ClassExpression": return;
      case "TryStatement": visit(node.handler, false); visit(node.finalizer, false); return;   // (a name missing inside try{} is caught there — the page goes on loading)
    }
    for (const k in node) { if (k === "type" || k === "start" || k === "end" || k === "loc") continue; const v = node[k]; if (Array.isArray(v)) v.forEach((x) => visit(x, false)); else if (v && typeof v.type === "string") visit(v, false); }
  };
  for (const st of ast.body) { if (st.type === "FunctionDeclaration") decl.add(st.id.name); else visit(st, false); }
  return { decl, refs };
}
export function hazards352(parts) {
  const info = parts.map((code) => loadRefs(acorn.parse(code, { ecmaVersion: "latest", sourceType: "script" })));
  const where = new Map(); info.forEach((x, i) => x.decl.forEach((n) => where.set(n, i)));
  const out = [];
  info.forEach((x, i) => x.refs.forEach((at, n) => { const j = where.get(n); if (j !== undefined && j > i) out.push({ name: n, usedIn: i, declaredIn: j, at, near: parts[i].slice(Math.max(0, at - 60), at + 60) }); }));
  return out;
}
