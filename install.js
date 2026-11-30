/**
 * install.js — 把 gewu 追加到当前 DSH profile
 *
 * 用法：
 *   node install.js                         # 只有一个 profile 时自动选它
 *   node install.js --profile desktop       # 桌面端 profile
 *   node install.js --profile web           # dsh web
 *   node install.js --profile headless      # 无界面
 *   node install.js --dry-run               # 只打印要写的内容
 *   node install.js --keep-turns 3          # 保留最近 3 轮
 *
 * 只追加一段 `- insert:`，不改已有条目；写前备份；发现 id: gewu 已存在就停。
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const packageJson = JSON.parse(fs.readFileSync(path.join(__dirname, 'package.json'), 'utf8'));

function arg(name, def = '') {
  const i = process.argv.indexOf(name);
  if (i < 0) return def;
  const v = process.argv[i + 1];
  return v && !v.startsWith('--') ? v : def;
}

function has(name) {
  return process.argv.includes(name);
}

function fail(message) {
  console.error('失败：' + message);
  process.exit(1);
}

const dshHome = process.env.DSH_HOME || path.join(os.homedir(), '.dsh');
const profilesDir = path.join(dshHome, 'profiles');
const wanted = String(arg('--profile', '')).trim();
const keepTurns = Math.max(1, Number(arg('--keep-turns', '1')) || 1);
const pluginPath = path.resolve(arg('--plugin', path.join(__dirname, 'gewu.js')));
const dryRun = has('--dry-run');

if (!fs.existsSync(pluginPath)) fail('插件文件不存在：' + pluginPath);
if (!fs.existsSync(profilesDir)) fail('找不到 DSH profiles 目录：' + profilesDir + '（可用 DSH_HOME 指定）');

const profiles = fs.readdirSync(profilesDir)
  .filter((name) => {
    try { return fs.statSync(path.join(profilesDir, name)).isDirectory(); } catch { return false; }
  })
  .filter((name) => fs.existsSync(path.join(profilesDir, name, 'cordis.patch.yml')));

if (!profiles.length) fail('没有任何带 cordis.patch.yml 的 profile：' + profilesDir);

let profile = wanted;
if (!profile) {
  if (profiles.length === 1) profile = profiles[0];
  else fail('有多个 profile，请用 --profile 指定：' + profiles.join(' / '));
}
if (!profiles.includes(profile)) {
  fail('profile 不存在或没有 cordis.patch.yml：' + profile + '（现有：' + profiles.join(' / ') + '）');
}

const patchFile = path.join(profilesDir, profile, 'cordis.patch.yml');
const current = fs.readFileSync(patchFile, 'utf8');
if (/(^|\n)\s*-\s*id:\s*gewu\b/.test(current)) {
  console.log('已安装：' + patchFile + ' 里已经有 id: gewu，不重复追加。');
  console.log('要改 keepTurns，请手动改那一段，或先备份后删掉整段再运行本脚本。');
  process.exit(0);
}

const yamlPath = pluginPath.replace(/\\/g, '/').replace(/'/g, "''");
const block = [
  '- insert:',
  '    - id: gewu',
  "      name: '" + yamlPath + "'",
  '      config:',
  '        keepTurns: ' + keepTurns,
].join('\n');
const next = current.replace(/\s+$/, '') + '\n\n# ── gewu：往轮思考不进下一轮上下文 ──\n' + block + '\n';

if (dryRun) {
  console.log('profile：' + profile);
  console.log('patch：' + patchFile);
  console.log('plugin：' + pluginPath);
  console.log('keepTurns：' + keepTurns);
  console.log('--- 将追加 ---');
  console.log(block);
  process.exit(0);
}

const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const backup = patchFile + '.bak-gewu-' + stamp;
fs.writeFileSync(backup, current, 'utf8');
fs.writeFileSync(patchFile, next, 'utf8');

console.log('已安装：' + patchFile);
console.log('备份：' + backup);
console.log('插件：' + pluginPath);
console.log('keepTurns：' + keepTurns);
console.log('下一步：重启 DSH，然后看 ~/.dsh/gewu/gewu.log 出现 [gewu] 已挂载 session=...');
console.log('版本：v' + packageJson.version);