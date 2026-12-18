import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const configPath = fileURLToPath(new URL('../config/tsconfig.decl-esm.json', import.meta.url));
const diagnosticHost = {
  getCanonicalFileName: (fileName) => fileName,
  getCurrentDirectory: ts.sys.getCurrentDirectory,
  getNewLine: () => ts.sys.newLine,
};

function reportDiagnostics(diagnostics) {
  console.error(ts.formatDiagnosticsWithColorAndContext(diagnostics, diagnosticHost));
}

const config = ts.getParsedCommandLineOfConfigFile(configPath, {}, {
  ...ts.sys,
  onUnRecoverableConfigFileDiagnostic: (diagnostic) => reportDiagnostics([diagnostic]),
});
if (!config) process.exit(1);

const program = ts.createProgram(config.fileNames, config.options);
const diagnostics = [...config.errors, ...ts.getPreEmitDiagnostics(program)];
if (diagnostics.length) {
  reportDiagnostics(diagnostics);
  if (diagnostics.some((diagnostic) => diagnostic.category === ts.DiagnosticCategory.Error)) process.exit(1);
}

// Bundler resolution accepts extensionless and directory imports in source files.
// Declaration consumers using NodeNext require the actual emitted .js specifier.
function normalizeDeclarationImports(context) {
  return (sourceFile) => {
    function rewrite(specifier) {
      if (!ts.isStringLiteral(specifier) || !/^\.\.?($|\/)/.test(specifier.text)) return specifier;

      const { resolvedModule } = ts.resolveModuleName(specifier.text, sourceFile.fileName, config.options, ts.sys);
      if (!resolvedModule || !resolvedModule.resolvedFileName.endsWith('.ts') || resolvedModule.resolvedFileName.endsWith('.d.ts')) {
        return specifier;
      }

      let relative = path.relative(path.dirname(sourceFile.fileName), resolvedModule.resolvedFileName)
        .split(path.sep).join('/').replace(/\.ts$/, '.js');
      if (!relative.startsWith('.')) relative = './' + relative;
      if (relative === specifier.text) return specifier;

      return ts.setTextRange(ts.setOriginalNode(context.factory.createStringLiteral(relative), specifier), specifier);
    }

    function visit(node) {
      return ts.visitEachChild(node, (child) => {
        if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && child === node.moduleSpecifier) {
          return rewrite(child);
        }
        if (ts.isImportTypeNode(node) && child === node.argument && ts.isLiteralTypeNode(child)) {
          return context.factory.updateLiteralTypeNode(child, rewrite(child.literal));
        }
        if (ts.isExternalModuleReference(node) && child === node.expression) {
          return rewrite(child);
        }
        return visit(child);
      }, context);
    }

    return visit(sourceFile);
  };
}

const result = program.emit(undefined, undefined, undefined, true, {
  afterDeclarations: [normalizeDeclarationImports],
});
if (result.diagnostics.length) reportDiagnostics(result.diagnostics);
if (result.emitSkipped || result.diagnostics.some((diagnostic) => diagnostic.category === ts.DiagnosticCategory.Error)) {
  process.exitCode = 1;
}
