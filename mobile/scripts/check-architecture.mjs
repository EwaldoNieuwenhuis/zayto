import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const mobileRoot = path.resolve(__dirname, "..");
const srcRoot = path.join(mobileRoot, "src");

const MAX_LINES = 1000;
const ALLOWED_RAW_SQLITE_FILES = new Set([
  path.join(srcRoot, "db", "client.ts"),
  path.join(srcRoot, "db", "client.web.ts"),
]);

const FORBIDDEN_PACKAGES = ["nativewind", "tailwindcss", "react-native-mmkv"];

function walkFiles(dir, results = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkFiles(fullPath, results);
    } else if (/\.(ts|tsx|js|jsx)$/.test(entry.name)) {
      results.push(fullPath);
    }
  }
  return results;
}

const errors = [];

// 1. Check package.json for forbidden dependencies
const pkgJson = JSON.parse(fs.readFileSync(path.join(mobileRoot, "package.json"), "utf8"));
const allDeps = {
  ...(pkgJson.dependencies ?? {}),
  ...(pkgJson.devDependencies ?? {}),
};
for (const pkg of FORBIDDEN_PACKAGES) {
  if (pkg in allDeps) {
    errors.push(`Forbidden dependency found in mobile/package.json: "${pkg}" (see AGENTS.md)`);
  }
}

// 2. Scan mobile/src/ for architectural invariants
const sourceFiles = walkFiles(srcRoot);
for (const filePath of sourceFiles) {
  const relPath = path.relative(mobileRoot, filePath).replace(/\\/g, "/");
  const content = fs.readFileSync(filePath, "utf8");
  const lineCount = content.split(/\r?\n/).length;

  if (lineCount > MAX_LINES) {
    errors.push(`File exceeds ${MAX_LINES} LOC limit (${lineCount} lines): ${relPath}`);
  }

  if (!ALLOWED_RAW_SQLITE_FILES.has(filePath) && /\bgetRawSqlite\s*\(/.test(content)) {
    errors.push(`Forbidden getRawSqlite() usage outside client*.ts: ${relPath}`);
  }

  if (
    !ALLOWED_RAW_SQLITE_FILES.has(filePath) &&
    /(?:from\s+["']expo-sqlite["']|require\(["']expo-sqlite["']\))/.test(content)
  ) {
    errors.push(`Forbidden direct expo-sqlite import outside client*.ts: ${relPath}`);
  }

  if (/\bsql\.raw\s*\(/.test(content)) {
    errors.push(`Forbidden Drizzle sql.raw() usage (use parameterized sql tags): ${relPath}`);
  }

  for (const pkg of FORBIDDEN_PACKAGES) {
    const importRe = new RegExp(`(?:from\\s+["']${pkg}|require\\(["']${pkg})`, "i");
    if (importRe.test(content)) {
      errors.push(`Forbidden import "${pkg}" found in: ${relPath}`);
    }
  }
}

if (errors.length > 0) {
  console.error("Architecture check failed (AGENTS.md invariants):");
  for (const err of errors) {
    console.error(`  - ${err}`);
  }
  process.exit(1);
}

console.log(`Architecture check passed (${sourceFiles.length} source files verified).`);
