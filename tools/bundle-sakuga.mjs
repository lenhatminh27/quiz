// Gộp Sakuga VFX thành một module: một bản core.js, rồi thân của từng component.
// Mỗi tệp gốc mang theo một bản sao của core (khoảng 100 KB) và tự bỏ qua nó nếu core đã có,
// nên cắt bản sao đó đi không làm đổi hành vi. Tệp gốc trong vendor/ giữ nguyên.
import { readFileSync, writeFileSync } from 'node:fs';

const PARTS = ['button', 'input', 'select', 'checkbox', 'tabs', 'dropzone', 'dialog', 'progress', 'toast'];
const read = (name) => readFileSync(new URL(`../vendor/sakuga-vfx/${name}.js`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');

const bodies = PARTS.map((name) => {
  const src = read(name);
  const from = src.indexOf('// >>> sakuga core'), end = '// <<< sakuga core\n', to = src.indexOf(end);
  if (from < 0 || to < from) throw new Error(`${name}.js: không thấy dấu mốc của core`);
  return src.slice(0, from) + src.slice(to + end.length);
});

const banner = '// Tạo bởi tools/bundle-sakuga.mjs (npm run sakuga). Đừng sửa tay.\n// Sakuga VFX, giấy phép MIT: vendor/sakuga-vfx/LICENSE\n';
writeFileSync(new URL('../src/sakuga/vendor.gen.js', import.meta.url), banner + [read('core'), ...bodies].join('\n'));
console.log(`Đã gộp core + ${PARTS.length} component`);
