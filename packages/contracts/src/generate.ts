import { mkdirSync, writeFileSync } from 'node:fs';
import { generatedFiles, serialize } from './schemas';

const directory = new URL('../schema/', import.meta.url);
mkdirSync(directory, { recursive: true });
for (const [name, value] of Object.entries(generatedFiles)) {
  writeFileSync(new URL(name, directory), serialize(value));
}
