# @repo/eslint-config

The repository's ESLint configs.

| Export | Used by | Adds |
| --- | --- | --- |
| `@repo/eslint-config/base` (`base.js`) | The other two | ESLint and typescript-eslint recommended rules, Prettier compatibility, the Turborepo plugin |
| `@repo/eslint-config/next-js` (`next.js`) | `apps/web` | React, React Hooks and Next.js rules |
| `@repo/eslint-config/shared` (`shared.js`) | Every package under `packages/` that both apps import | Bans React Native, Expo, Next, `react-dom` and `@legendapp/*` imports, because shared packages run on the phone and the web |
