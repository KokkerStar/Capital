import { ESLint } from 'eslint';
import { describe, expect, it } from 'vitest';

const eslint = new ESLint({ cwd: process.cwd() });

async function ruleIds(code: string, filePath: string): Promise<string[]> {
  const results = await eslint.lintText(code, { filePath });
  return results.flatMap((result) =>
    result.messages.map((message) => message.ruleId).filter((id): id is string => id !== null),
  );
}

describe('ESLint layer boundaries', () => {
  it.each([
    ['src/ui/Fake.tsx', "import { x } from '../storage/repo';\nconsole.log(x);\n"],
    ['src/ui/deep/Fake.tsx', "import { x } from '../../storage';\nconsole.log(x);\n"],
    ['src/ui/Fake.tsx', "import { openDB } from 'idb';\nconsole.log(openDB);\n"],
    ['src/domain/fake.ts', "import { useState } from 'react';\nconsole.log(useState);\n"],
    [
      'src/domain/fake.ts',
      "import { createRoot } from 'react-dom/client';\nconsole.log(createRoot);\n",
    ],
    ['src/domain/fake.ts', "import { openDB } from 'idb';\nconsole.log(openDB);\n"],
    ['src/domain/fake.ts', "import { x } from '../app';\nconsole.log(x);\n"],
    ['src/storage/fake.ts', "import { x } from '../ui/App';\nconsole.log(x);\n"],
    ['src/storage/fake.ts', "import { useState } from 'react';\nconsole.log(useState);\n"],
    ['src/app/fake.ts', "import { x } from '../ui/App';\nconsole.log(x);\n"],
  ])('blocks forbidden import in %s', async (filePath, code) => {
    const ids = await ruleIds(code, filePath);
    expect(ids).toContain('no-restricted-imports');
  });

  it.each([
    ['src/ui/Fake.tsx', "import { x } from '../app';\nconsole.log(x);\n"],
    ['src/app/fake.ts', "import { x } from '../storage';\nconsole.log(x);\n"],
    ['src/storage/fake.ts', "import { x } from '../domain';\nconsole.log(x);\n"],
  ])('allows valid import in %s', async (filePath, code) => {
    const ids = await ruleIds(code, filePath);
    expect(ids).not.toContain('no-restricted-imports');
  });
});
