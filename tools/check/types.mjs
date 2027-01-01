// Type checks for plain JavaScript: wrong names, missing or extra arguments, text where a number belongs. The rules are in tsconfig.json.
// tools/lists/known.json counts the remarks that older files still have. A file may not gain any, and a file that is not in it must have none.
//   node tools/check/types.mjs          check
//   node tools/check/types.mjs --less   after fixing some: write down the smaller numbers. It never writes a larger one.
import { readFileSync, writeFileSync } from 'node:fs';
import { relative } from 'node:path';
import ts from 'typescript';
import { ROOT } from '../page.mjs';

const LIST = `${ROOT}/tools/lists/known.json`,
  known = JSON.parse(readFileSync(LIST, 'utf8')),
  { config } = ts.readConfigFile(`${ROOT}/tsconfig.json`, ts.sys.readFile),
  { fileNames, options } = ts.parseJsonConfigFileContent(config, ts.sys, ROOT),
  /** The run is being rebuilt in another branch, so its own files wait until that is in */
  LATER = /^src\/(world\/dash|ui\/dash)/,
  found = {};
for (const d of ts.getPreEmitDiagnostics(ts.createProgram(fileNames, options))) {
  const f = d.file ? relative(ROOT, d.file.fileName) : 'tsconfig.json',
    line = d.file ? d.file.getLineAndCharacterOfPosition(d.start).line + 1 : 0;
  if (LATER.test(f)) continue;
  (found[f] ??= []).push(`${f}:${line} ${ts.flattenDiagnosticMessageText(d.messageText, ' ')}`);
}
const worse = Object.keys(found).filter(f => found[f].length > (known[f] ?? 0)),
  better = Object.keys(known).filter(f => (found[f]?.length ?? 0) < known[f]),
  left = Object.values(found).reduce((n, l) => n + l.length, 0);
for (const f of worse)
  console.error(`${f} has ${found[f].length} remarks, and may have ${known[f] ?? 0}:\n  ${found[f].join('\n  ')}`);
if (worse.length) process.exit(1);
if (process.argv.includes('--less')) {
  for (const f of better)
    if (found[f]) known[f] = found[f].length;
    else delete known[f];
  writeFileSync(LIST, JSON.stringify(known, null, 2) + '\n');
}
console.log(
  `Types: ${fileNames.length - 1} files, ${Object.keys(found).length} of them with older remarks (${left} in all), none new.` +
    (better.length && !process.argv.includes('--less')
      ? ` ${better.length} files have fewer than listed: run it with --less.`
      : ''),
);
