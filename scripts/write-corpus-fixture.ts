import { writeFileSync } from 'node:fs';
import { corpus } from './english-corpus';

writeFileSync('tests/fixtures/english-corpus.json', JSON.stringify(corpus([300, 317])));
console.log('wrote english corpus fixture');
