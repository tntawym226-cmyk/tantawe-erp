/* فحص ثابت: ممنوع دالة عامة معرّفة مرتين في js/*.js
   النسخة اللي بتتحمّل الأول بتتحمّل وبعدين بتتغطى — لكن لو اتغير ترتيب التحميل
   النسخة القديمة (اللي ممكن تكون فتحت صلاحيات) بترجع تشتغل. */
import fs from 'node:fs';
import path from 'node:path';

const dir = path.join(path.dirname(new URL(import.meta.url).pathname), '..', 'js');
const files = fs.readdirSync(dir).filter(f => f.endsWith('.js')).sort();
const decl = new Map();
for (const f of files) {
  const src = fs.readFileSync(path.join(dir, f), 'utf8');
  for (const m of src.matchAll(/^function\s+([A-Za-z_$][\w$]*)\s*\(/gm)) {
    const name = m[1];
    decl.set(name, [...(decl.get(name) || []), f]);
  }
}
const dups = [...decl.entries()].filter(([, v]) => v.length > 1);
console.log(`ملفات: ${files.length} · دوال عامة: ${decl.size} · معرّفة مرتين: ${dups.length}`);
for (const [name, where] of dups) console.log(`  ${name}: ${where.join(' , ')}`);
if (dups.length) { console.log('نتيجة: FAIL'); process.exit(1); }
console.log('نتيجة: OK');
