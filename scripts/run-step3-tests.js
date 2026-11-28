const { execSync } = require("child_process");
const path = require("path");

const nodeWrapper = (scriptPath) => `
node -e "
const ts = require('typescript');
const fs = require('fs');
const path = require('path');
const Module = require('module');
const origResolve = Module._resolveFilename;
Module._resolveFilename = function(request, parent, isMain, options) {
  if (request.startsWith('@/')) {
    request = path.join(process.cwd(), request.slice(2));
  }
  return origResolve.call(this, request, parent, isMain, options);
};
require.extensions['.ts'] = function(module, filename) {
  const content = fs.readFileSync(filename, 'utf8');
  const compiled = ts.transpileModule(content, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true }
  }).outputText;
  module._compile(compiled, filename);
};
require('${scriptPath}');
"
`;

try {
  execSync(nodeWrapper("./scripts/test-step3-properties.ts"), {
    stdio: "inherit",
    cwd: process.cwd(),
  });
} catch (err) {
  process.exit(1);
}
