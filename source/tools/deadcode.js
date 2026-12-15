// Finds and removes code nothing can reach: function declarations never named anywhere else,
// and ACT/SHEETS/SUB/INP/CH handlers whose name never appears anywhere else in the page.
// Repeats until nothing more is found. Usage: node tools/deadcode.js main.js full.html out.js
const acorn = require('/opt/node-tools/node_modules/acorn');
const fs = require('fs');
let src = fs.readFileSync(process.argv[2], 'utf8');
const fullOther = fs.readFileSync(process.argv[3], 'utf8');
const keep = new Set((process.argv[5] || '').split(',').filter(Boolean));
const removedAll = [];
function countWord(text, w) { const re = new RegExp('(^|[^A-Za-z0-9_$])' + w.replace(/\$/g, '\\$') + '(?![A-Za-z0-9_$])', 'g'); return (text.match(re) || []).length; }
for (let pass = 0; pass < 10; pass++) {
  const ast = acorn.parse(src, { ecmaVersion: 2022, sourceType: 'script', ranges: true });
  const cands = [];
  function visit(body) {
    for (const st of body) {
      if (st.type === 'FunctionDeclaration') cands.push({ name: st.id.name, start: st.start, end: st.end, kind: 'fn' });
      if (st.type === 'ExpressionStatement' && st.expression.type === 'AssignmentExpression' && st.expression.left.type === 'MemberExpression' &&
          st.expression.left.object.type === 'Identifier' && ['ACT', 'SHEETS', 'SUB', 'INP', 'CH'].includes(st.expression.left.object.name) && !st.expression.left.computed)
        cands.push({ name: st.expression.left.property.name, start: st.start, end: st.end, kind: st.expression.left.object.name });
    }
  }
  // the app is one IIFE: find its body
  walkTop(ast.body);
  function walkTop(body) {
    for (const st of body) {
      let fn = null;
      if (st.type === 'ExpressionStatement') {
        let e = st.expression; if (e.type === 'UnaryExpression') e = e.argument;
        if (e.type === 'CallExpression' && (e.callee.type === 'FunctionExpression')) fn = e.callee;
        if (e.type === 'CallExpression' && e.callee.type === 'MemberExpression' && e.callee.object.type === 'FunctionExpression') fn = e.callee.object;
      }
      if (fn) visit(fn.body.body); else visit([st]);
    }
  }
  const rest = src;
  const dead = cands.filter(c => !keep.has(c.name)).filter(c => {
    const inside = src.slice(c.start, c.end);
    const total = countWord(src, c.name) + countWord(fullOther, c.name);
    const self = countWord(inside, c.name);
    return total - self === 0;
  });
  if (!dead.length) break;
  dead.sort((a, b) => b.start - a.start);
  for (const d of dead) {
    // take the whole lines, plus any comment lines directly above
    let s = src.lastIndexOf('\n', d.start - 1) + 1, e = src.indexOf('\n', d.end); if (e < 0) e = src.length;
    if (src.slice(d.end, e).trim() !== '') e = d.end; // something else on the line
    while (true) { const ps = src.lastIndexOf('\n', s - 2) + 1; const line = src.slice(ps, s - 1); if (/^\s*\/\/(?! -{10})/.test(line)) s = ps; else break; }
    src = src.slice(0, s) + src.slice(e + 1);
    removedAll.push(d.kind + ' ' + d.name);
  }
}
fs.writeFileSync(process.argv[4], src);
console.log('removed', removedAll.length); console.log(removedAll.join('\n'));
