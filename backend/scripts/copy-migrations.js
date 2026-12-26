const fs = require('fs');
const path = require('path');

const backendDir = path.resolve(__dirname, '..');
const sourceDir = path.join(backendDir, 'src', 'db', 'migrations');
const destinationDir = path.join(backendDir, 'dist', 'db', 'migrations');

if (!fs.existsSync(sourceDir)) {
  throw new Error(`Migration source directory not found: ${sourceDir}`);
}

fs.mkdirSync(destinationDir, { recursive: true });

const migrationFiles = fs
  .readdirSync(sourceDir)
  .filter((fileName) => fileName.endsWith('.sql'))
  .sort();

if (migrationFiles.length === 0) {
  throw new Error(`No SQL migration files found in: ${sourceDir}`);
}

for (const fileName of migrationFiles) {
  fs.copyFileSync(
    path.join(sourceDir, fileName),
    path.join(destinationDir, fileName)
  );
}

console.log(`[Build] Copied ${migrationFiles.length} SQL migration file(s) to dist/db/migrations.`);
