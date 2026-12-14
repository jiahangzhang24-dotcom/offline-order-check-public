#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { parseArgs } = require('node:util');
const vm = require('node:vm');

const help = `对单台 · Order Check (Node.js 20+)
用法：node order-check.cjs 店铺.csv 仓库.csv [选项]
  --left-id 列         店铺订单号列
  --left-amount 列     店铺金额列
  --right-id 列        仓库订单号列
  --right-amount 列    仓库金额列
  --group-lines        同一订单多行求和（仅确认是分项时启用；默认标记重复）
  --out, -o 文件       新建异常清单，不覆盖已有文件；默认向标准输出写 CSV
  --fail-on-diff       发现异常时仍导出清单，但以状态码 1 退出
  --help, -h           查看帮助
列可用表头原文或从 1 开始的列号。默认识别常见表头，歧义时请指定列号。
只接受 UTF-8 或 GB18030 的逗号分隔 CSV，每侧最多 10 MiB、50,000 条。
汇总写入标准错误。核对完成返回 0（除非指定 --fail-on-diff）；运行错误返回 2。
例：node order-check.cjs shop.csv warehouse.csv -o issues.csv
`;

function optionsFor(args) {
  const string = { type: 'string' };
  const parsed = parseArgs({
    args, allowPositionals: true, tokens: true,
    options: {
      'left-id': string, 'left-amount': string, 'right-id': string, 'right-amount': string,
      'group-lines': { type: 'boolean' }, 'fail-on-diff': { type: 'boolean' },
      out: { type: 'string', short: 'o' }, help: { type: 'boolean', short: 'h' }
    }
  });
  const seen = new Set();
  for (const token of parsed.tokens) {
    if (token.kind !== 'option') continue;
    if (seen.has(token.name)) throw Error('请勿重复指定 --' + token.name);
    seen.add(token.name);
  }
  return parsed;
}

// Only execute the trusted, packaged core beside this script, never input CSV text.
function loadCore() {
  const source = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
  const script = source.match(/<script id="core">([\s\S]+?)<\/script>/);
  if (!script) throw Error('index.html 缺少对账核心，请使用完整的程序包。');
  return vm.runInNewContext(script[1] + ';core', { TextDecoder }, {
    filename: 'index.html', contextCodeGeneration: { strings: false, wasm: false }
  });
}

function readTable(core, filename, label) {
  const max = 10 * 1024 * 1024;
  try {
    const stat = fs.statSync(filename);
    if (!stat.isFile()) throw Error('请选择普通 CSV 文件。');
    if (stat.size > max) throw Error('文件超过 10 MiB。');
    const bytes = fs.readFileSync(filename);
    if (bytes.length > max) throw Error('文件超过 10 MiB。');
    return core.parse(core.decode(bytes));
  } catch (error) {
    throw Error(label + '：' + error.message);
  }
}

// A batch process cannot ask a user to inspect a guess. Reject ambiguous headers.
const common = {
  id: /^(?:订单号|订单编号|订单号码|订单id|单号|id|order(?:id|no|number))$/i,
  amount: /^(?:金额|应收|实收|应收金额|实收金额|订单金额|金额合计|合计金额|amount|total|orderamount|ordertotal)$/i
};

function columns(headers, side, opts) {
  function column(kind) {
    const option = side + '-' + kind;
    const selector = opts[option];
    if (selector !== undefined && /^\d+$/.test(selector)) {
      const index = Number(selector) - 1;
      if (index >= 0 && index < headers.length) return index;
      throw Error('--' + option + ' 列号应在 1 到 ' + headers.length + ' 之间。');
    }
    const matches = [];
    headers.forEach((name, index) => {
      const found = selector === undefined
        ? common[kind].test(name.replace(/[\s_-]/g, ''))
        : name === selector.trim();
      if (found) matches.push(index);
    });
    if (matches.length !== 1) throw Error('无法唯一确定 --' + option + '，请指定从 1 开始的列号。');
    return matches[0];
  }
  const id = column('id'), amount = column('amount');
  if (id === amount) throw Error('--' + side + '-id 与 --' + side + '-amount 不能是同一列。');
  return [id, amount];
}

function run(args) {
  const { values, positionals } = optionsFor(args);
  if (values.help) return process.stdout.write(help);
  if (positionals.length !== 2) throw Error('请提供两份 CSV 文件。使用 --help 查看示例。');
  if (values.out === '') throw Error('--out 需要文件名。');
  const core = loadCore();
  const left = readTable(core, positionals[0], '店铺');
  const right = readTable(core, positionals[1], '仓库');
  const records = core.compare(left, right, columns(left.headers, 'left', values),
    columns(right.headers, 'right', values), { group: Boolean(values['group-lines']) });
  const csv = core.report(records);
  if (values.out && values.out !== '-') {
    try {
      fs.writeFileSync(values.out, csv, { flag: 'wx', mode: 0o600 });
    } catch (error) {
      if (error.code === 'EEXIST') throw Error('输出文件已存在，请另选新文件名。');
      throw error;
    }
  } else {
    process.stdout.write(csv);
  }
  const matched = records.filter(record => record.type === 'matched').length;
  const issues = records.length - matched;
  console.error(matched + ' 条相符 · ' + issues + ' 条需处理');
  if (issues && values['fail-on-diff']) process.exitCode = 1;
}

function fail(error) {
  console.error('对单台：' + error.message);
  process.exitCode = 2;
}
process.stdout.on('error', fail);
try { run(process.argv.slice(2)); } catch (error) { fail(error); }
