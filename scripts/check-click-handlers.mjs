/**
 * Fails when a function with an optional value, such as `openQueue(doctorId?: string)`, is handed to a
 * button as it is. React then passes the click event in place of that value. TypeScript allows it,
 * and the screen only breaks when somebody presses the button. Write `() => openQueue()` instead.
 */
import path from "node:path";
import ts from "typescript";

const root = process.cwd();
const config = ts.getParsedCommandLineOfConfigFile(path.join(root, "tsconfig.json"), {}, { ...ts.sys, onUnRecoverableConfigFileDiagnostic() {} });
const program = ts.createProgram(config.fileNames.filter((file) => !file.includes("/.next")), config.options);
const checker = program.getTypeChecker();
const found = [];

const firstArgument = (type, node) => {
  const signature = checker.getNonNullableType(type).getCallSignatures()[0];
  if (!signature) return undefined;
  const parameter = signature.parameters[0];
  return parameter ? checker.typeToString(checker.getTypeOfSymbolAtLocation(parameter, node)) : "";
};

function check(node) {
  if (!ts.isIdentifier(node) && !ts.isPropertyAccessExpression(node) && !ts.isConditionalExpression(node)) return;
  const wantedType = checker.getContextualType(node);
  if (!wantedType) return;
  const given = firstArgument(wantedType, node);
  const takes = firstArgument(checker.getTypeAtLocation(node), node);
  if (given === undefined || !takes) return;
  // Fine: it takes an event itself, or the caller really gives it a value.
  if (/Event|=>/.test(takes) || (given !== "" && !/Event/.test(given))) return;
  const file = node.getSourceFile();
  found.push(`${path.relative(root, file.fileName)}:${file.getLineAndCharacterOfPosition(node.getStart()).line + 1}  ${node.getText()} takes "${takes}" but would get the click event`);
}

function walk(node) {
  if (ts.isJsxExpression(node) && ts.isJsxAttribute(node.parent) && node.expression) check(node.expression);
  else if (ts.isPropertyAssignment(node)) check(node.initializer);
  ts.forEachChild(node, walk);
}
for (const file of program.getSourceFiles()) if (!file.isDeclarationFile && file.fileName.includes("/src/")) walk(file);

if (found.length) {
  console.error(`A button would pass its click event as a value. Wrap the function: () => name()\n\n${found.join("\n")}\n`);
  process.exit(1);
}
