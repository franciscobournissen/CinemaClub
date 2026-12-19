// The project has no @types/node, so node modules are loaded through a dynamic import whose
// specifier the compiler cannot resolve statically; the unit-test runner executes under Node.
interface DirEntry { name: string; isDirectory(): boolean }
interface NodeFs {
  readdirSync(dir: string, opts: { withFileTypes: true }): DirEntry[];
  readFileSync(path: string, enc: 'utf8'): string;
}

// Headings and brand use plain text and SVG icons; emoji render inconsistently across platforms.
const PICTOGRAPHIC = /\p{Extended_Pictographic}/u;

async function loadNode(): Promise<{ fs: NodeFs; root: string }> {
  const load = (name: string): Promise<unknown> => import(/* @vite-ignore */ name);
  const fs = (await load('node:fs')) as NodeFs;
  const proc = (globalThis as unknown as { process: { cwd(): string } }).process;
  return { fs, root: proc.cwd() + '/src/app' };
}

function htmlFiles(fs: NodeFs, dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const path = dir + '/' + entry.name;
    if (entry.isDirectory()) return htmlFiles(fs, path);
    return entry.name.endsWith('.html') ? [path] : [];
  });
}

describe('templates', () => {
  it('finds the templates under src/app', async () => {
    const { fs, root } = await loadNode();
    expect(htmlFiles(fs, root).length).toBeGreaterThan(20);
  });

  it('contain no emoji (Extended_Pictographic)', async () => {
    const { fs, root } = await loadNode();
    const offenders = htmlFiles(fs, root).filter(f => PICTOGRAPHIC.test(fs.readFileSync(f, 'utf8')));
    expect(offenders).toEqual([]);
  });
});
