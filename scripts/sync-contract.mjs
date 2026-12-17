// Copia o contrato da API (schemas Zod + tipos) do repositório backend irmão.
// Uso: npm run sync-contract   (requer ../Custos3DBE ou ../backend ao lado desta pasta)
import { copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// Procura o repositório do backend ao lado deste (nome do git clone ou pasta «backend»).
const candidates = process.env.BACKEND_DIR ? [process.env.BACKEND_DIR] : ['../Custos3DBE', '../backend'];
const source = candidates.map((c) => path.resolve(root, c, 'src/contract')).find((p) => existsSync(p)) ?? path.resolve(root, candidates[0], 'src/contract');
const target = path.join(root, 'src/contract');
if (!existsSync(source)) {
  console.error(`Contrato não encontrado em ${source}. Defina BACKEND_DIR.`);
  process.exit(1);
}
const header = '// ⚠️ Ficheiro gerado por `npm run sync-contract` a partir de backend/src/contract. Não editar aqui.\n';
for (const file of ['schemas.ts', 'filament-catalog.ts', 'extras.ts', 'formulas.ts', 'calculation.ts', 'materials.ts', 'persons.ts', 'dto.ts', 'index.ts']) {
  const content = readFileSync(path.join(source, file), 'utf8');
  writeFileSync(path.join(target, file), header + content.replace(/^\/\/ ⚠️.*\n/, ''));
}
console.log(`Contrato sincronizado de ${source}`);
