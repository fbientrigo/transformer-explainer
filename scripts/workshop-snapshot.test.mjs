import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import test from 'node:test';
import ts from 'typescript';

function transpile(path) {
  return ts.transpileModule(readFileSync(new URL(path, import.meta.url), 'utf8'), {
    compilerOptions: { module:ts.ModuleKind.ESNext, target:ts.ScriptTarget.ES2022 }
  }).outputText;
}
const toUri = (text) => 'data:text/javascript;base64,' + Buffer.from(text).toString('base64');
const contract = toUri(transpile('../src/workshop/model/contract.ts'));
const parserModule = transpile('../src/workshop/model/parseSnapshot.ts')
  .replace(/from ['"]\.\/contract['"]/, `from '${contract}'`);
const { parseSnapshot } = await import(toUri(parserModule));

function sample() {
  return { schema:'workshop.snapshot.v1',
    model:{id:'local-ci',architecture:'decoder-transformer',source:'test-only',tokenizer:'character',
      layers:1,heads:1,embeddingDim:32,parameterCount:1000},
    input:{tokens:['a','b','c'],tokenIds:[0,1,2]},
    layers:[{index:0,attention:[[[1,0,0],[.5,.5,0],[.25,.25,.5]]]}],
    output:{candidates:[{token:'a',logit:2},{token:'b',logit:1}],selectedToken:'a'},
    training:{steps:1,losses:[{step:1,loss:1.2}],device:'cpu'} };
}
test('accepts a valid explicitly labeled test snapshot', () => {
  const obj = sample(); assert.equal(parseSnapshot(JSON.stringify(obj)).model.id, 'local-ci');
});
test('rejects oversized, malformed, noncausal and inconsistent snapshots', () => {
  assert.throws(() => parseSnapshot('not JSON'));
  assert.throws(() => parseSnapshot(' '.repeat(4*1024*1024+1)));
  const bad = sample();bad.layers[0].attention[0][0][1]=.1;
  assert.throws(() => parseSnapshot(JSON.stringify(bad)));
  const badCount = sample();badCount.model.layers=2;
  assert.throws(() => parseSnapshot(JSON.stringify(badCount)));
  const nan = sample();nan.output.candidates[0].logit='NaN';
  assert.throws(() => parseSnapshot(JSON.stringify(nan)));
  const unsafe = sample();unsafe.model.id='<script>alert(1)</script>'; // escaped by Svelte, not evaluated
  assert.equal(parseSnapshot(JSON.stringify(unsafe)).model.id,unsafe.model.id);
});

test('tiny_model.py snapshot builder downsamples >200 training steps to pass parseSnapshot', () => {
  const toolsDir = fileURLToPath(new URL('../tools', import.meta.url));
  const pyCode = [
    'import json, sys',
    'sys.path.insert(0, sys.argv[1])',
    'import tiny_model',
    'history = [{"step": s, "loss": round(3.0 / s, 6)} for s in range(1, 251)]',
    'snap = tiny_model.build_snapshot(',
    '  layers=1, heads=1, embedding=32, parameter_count=1000,',
    '  preview="abc", vocab={"a": 0, "b": 1, "c": 2},',
    '  matrices=[{"index": 0, "attention": [[[1.0, 0.0, 0.0], [0.5, 0.5, 0.0], [0.25, 0.25, 0.5]]]}],',
    '  candidates=[{"token": "a", "logit": 2.0}, {"token": "b", "logit": 1.0}],',
    '  selected_token="a", steps=250, history=history, device="cpu"',
    ')',
    'print(json.dumps(snap))'
  ].join('\n');
  let raw;
  for (const bin of process.platform === 'win32' ? ['python', 'py'] : ['python3', 'python']) {
    try {
      raw = execFileSync(bin, ['-c', pyCode, toolsDir], { encoding: 'utf8' });
      break;
    } catch (err) {
      if (err?.code !== 'ENOENT') throw err;
    }
  }
  assert.ok(raw, 'Python interpreter not found to verify tiny_model.py snapshot builder');
  const parsed = parseSnapshot(raw);
  assert.equal(parsed.training?.steps, 250);
  assert.equal(parsed.training?.losses.length, 200);
  assert.equal(parsed.training?.losses[0].step, 1);
  assert.equal(parsed.training?.losses[199].step, 250);
});
