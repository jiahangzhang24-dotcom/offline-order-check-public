'use strict';

const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test, after } = require('node:test');
const vm = require('node:vm');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ordercheck-cli-'));
after(() => fs.rmSync(tmp, { recursive: true, force: true }));
const cli = path.join(__dirname, 'order-check.cjs');
const shop = path.join(__dirname, 'shop.csv');
const warehouse = path.join(__dirname, 'warehouse.csv');
const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
const script = html.match(/<script id="core">([\s\S]+?)<\/script>/)[1];
const core = vm.runInNewContext(script + ';core', { TextDecoder });

function write(name, content) {
  const file = path.join(tmp, name);
  fs.writeFileSync(file, content);
  return file;
}

function run(status, ...args) {
  const result = spawnSync(process.execPath, [cli, ...args], { cwd: tmp, encoding: 'utf8' });
  assert.ifError(result.error);
  assert.equal(result.status, status, result.stderr);
  if (status === 2) {
    assert.equal(result.stdout, '');
    assert.doesNotMatch(result.stderr, /\n\s+at /);
  }
  return result;
}

function browserReport(a, b, ma = [0, 1], mb = [0, 1], group = false) {
  const read = file => core.parse(core.decode(fs.readFileSync(file)));
  return core.report(core.compare(read(a), read(b), ma, mb, { group }));
}

test('help, invalid flags, argument counts and missing files', () => {
  const help = run(0, '--help');
  assert.match(help.stdout, /--left-id/);
  assert.match(help.stdout, /--group-lines/);
  run(2);
  run(2, shop, warehouse, '--typo');
  run(2, shop, warehouse, '--left-id', '1', '--left-id', '2');
  run(2, shop, warehouse, 'extra.csv');
  run(2, shop, 'missing.csv');
  run(2, shop, tmp);
});

test('sample output is byte-identical to browser export, with a separate summary', () => {
  const { stdout, stderr } = run(0, shop, warehouse);
  assert.equal(stdout, browserReport(shop, warehouse));
  assert.ok(stdout.startsWith('\uFEFF'));
  assert.equal(core.parse(stdout).rows.length, 5);
  assert.match(stderr, /2 条相符.*5 条需处理/);
  assert.equal(run(1, '--fail-on-diff', shop, warehouse).stdout, stdout);
});

test('different header names and 1-based positions on each side, precise cents and text IDs', () => {
  const a = write('店 铺.csv', '价,编号,备注\r\n90071992547409.92,0001,"一,二"\r\n2,1,ok');
  const b = write('仓.csv', 'ref,code,price\n1,x,2.00\n0001,x,90071992547409.93');
  const { stdout } = run(0, a, b, '--left-id', '编号', '--right-id=1', '--left-amount', '1', '--right-amount', 'price');
  assert.equal(stdout, browserReport(a, b, [1, 0], [0, 2]));
  assert.equal(core.parse(stdout).rows.length, 1);
  assert.match(stdout, /"0001"/);
  assert.match(stdout, /"-0\.01"/);
});

test('ambiguous, missing, overlapping or out-of-bounds columns are rejected before writing', () => {
  const a = write('ambiguous.csv', 'id,amount,amount\n1,1,2');
  assert.match(run(2, a, warehouse).stderr, /--left-amount/);
  run(2, a, warehouse, '--left-amount', 'amount');
  run(0, a, warehouse, '--left-amount', '3');
  for (const value of ['0', '1', '9999', 'unknown', '']) {
    run(2, shop, warehouse, '--left-amount', value);
  }
  run(2, shop, warehouse, '--right-id', '实收金额');
});

test('exclusive file output: no overwrite of previous report or source', () => {
  const src = write('local input.csv', 'id,amount\na,1');
  const before = fs.readFileSync(src);
  const file = path.join(tmp, '异常 清单.csv');
  assert.equal(run(0, src, warehouse, '-o', file).stdout, '');
  assert.equal(fs.readFileSync(file, 'utf8'), browserReport(src, warehouse));
  run(2, shop, warehouse, '--out', file);
  assert.equal(fs.readFileSync(file, 'utf8'), browserReport(src, warehouse));
  run(2, src, warehouse, '--out', src);
  assert.deepEqual(fs.readFileSync(src), before);
});

test('duplicate lines stay exceptions unless explicitly grouped', () => {
  const a = write('lines.csv', 'order_id,amount\n001,0.10\n001,0.20');
  const b = write('paid.csv', 'total,Order ID\n0.30,001');
  const ordinary = run(1, a, b, '--fail-on-diff').stdout;
  assert.equal(ordinary, browserReport(a, b, [0, 1], [1, 0]));
  assert.match(ordinary, /重复/);
  const grouped = run(0, a, b, '--group-lines', '--fail-on-diff').stdout;
  assert.equal(grouped, browserReport(a, b, [0, 1], [1, 0], true));
  assert.equal(grouped.trim().split('\n').length, 1);
});

test('mixed GB18030 and UTF-8, quoted multiline input and formula neutralization', () => {
  const a = write('gb.csv', Buffer.from('b6a9b5a5bac52cbdf0b6ee2cb1b8d7a20d0a3030312c302e31302c22c4cfc0d62cbcd72222d2d222220d0a9532823622', 'hex'));
  const b = write('utf.csv', '\uFEFFid,amount\n001,0.10\n" =SUM(1,2)",2\n+11,@bad');
  const csv = run(0, a, b).stdout;
  assert.equal(csv, browserReport(a, b));
  assert.match(csv, /"'=SUM\(1,2\)"/);
  assert.match(csv, /"'\+11"/);
  assert.match(csv, /"'@bad"/);
  assert.equal(core.parse(csv).rows.length, 2);
});

test('malformed, too many rows or oversized input leaves no report', () => {
  const broken = write('broken.csv', 'id,amount\n001,"a');
  const many = write('many.csv', 'id,amount\n' + '1,1\n'.repeat(50001));
  const huge = write('huge.csv', 'id,amount\n');
  fs.truncateSync(huge, 10 * 1024 * 1024 + 1);
  const output = path.join(tmp, 'not-written.csv');
  for (const file of [broken, many, huge]) {
    run(2, shop, file, '--out', output);
    assert.ok(!fs.existsSync(output));
  }
});
