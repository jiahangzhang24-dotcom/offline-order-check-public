# 对单台 · Offline Order Check

**在本机对两份订单 CSV。** 按订单号找单边记录、重复单和金额差，并导出异常列表。无需联网、账号、服务器或插件。

打开 `index.html`（Edge / Chrome），点「用模拟订单试一下」，或导入仓库里的 shop.csv 和 warehouse.csv。然后用自己的订单表和仓库表分别选择订单号、金额列，点「开始核对」。

| 模拟订单 | 应看到 |
|---|---|
| 000741、000745 | 相符 |
| 000742 | 店铺 52.50 / 仓库 55.00，差额 −2.50 |
| 000743 / 000746 | 分别仅店铺 / 仅仓库有 |
| 000744 | 店铺有重复单，不自动配对 |
| 000747 | 金额无效 |

**注意：** 比较的是同一口径金额。订单标价与扣费后结算净额不同，不一定是漏款。只支持逗号分隔 CSV，UTF-8 或 GB18030，每侧上限 10 MiB / 50,000 条。按人民币两位小数核对，不包含银行结算、手续费模型、多币种或 XLSX 支持。订单号按文本比较，去掉首尾空格，保留源文件的前导零；在 Excel 查看导出清单时请通过「从文本/CSV」按文本导入订单号列，避免 Excel 自动转数字。

**反馈：** 只提供字段名、虚构样例和预期结果。不要上传真实客户订单或地址。项目不收集遥测。

## English

Order Check compares two order CSVs by text order ID and flags unmatched, duplicate and incorrect amounts. Open `index.html` locally in a recent Edge/Chrome browser and try the embedded sample. Export produces all exceptions, regardless of the selected filter. Use comparable amounts in CNY, not gross prices vs. fees-deducted payouts. Data is processed locally; no accounts or external dependencies.

## Development

Run `node test.cjs` from the source directory (Node 20+). The tests execute the exact scripts embedded in the shipped HTML. Early-stage release. The initial implementation was prepared with OpenAI Dot and AI-assisted development. See LICENSE for reuse terms.

## v0.2：分包明细、退款和来源追踪

- 默认仍将重复订单号作为异常。只有确认多行代表商品、分包或负数退款，才勾选「多行金额按订单汇总」。金额先转为整数分再相加；一行金额无效时不会把它当零。
- 导出附两侧的数据行编号（从表头之后第一条非空记录算起）。多行订单会列出所有参与计算的行。
- 不自动推算手续费、税率或平台规则；输入两侧必须是同一金额口径。
- 多行样例：导入 split-shop.csv 和 split-warehouse.csv。关闭汇总时 00100 标重复；开启后 70.20 + 29.80 − 10.00 = 90.00，与仓库相符。

## 命令行批处理

浏览器版不需要 Node。若常要核对同样列名的两个文件，可在安装 Node 20+ 后运行：

    node order-check.cjs shop.csv warehouse.csv --out exceptions.csv

`--group-lines` 开启明细汇总，`--help` 查看手动列映射和退出码。输出文件已存在时不覆盖。运行 `node cli.test.cjs` 验证命令行。
