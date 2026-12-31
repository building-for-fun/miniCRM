# Testing

miniCRM uses [Vitest](https://vitest.dev/) for unit tests.

## Commands

```bash
# Run tests in watch mode
npm test

# Run tests once (CI / pre-push)
npm run test:run

# Run one test file
npx vitest run src/lib/import-mapping.test.ts
```

## Conventions

- Place unit tests beside the source file using `.test.ts` or `.test.tsx`.
- Keep tests in the `src/` tree so the Vitest include pattern discovers them.
- Use the Node environment for domain logic, utilities, and server-side functions.
- Add a per-file `@vitest-environment jsdom` directive only for tests that need browser APIs.
- Prefer testing observable behaviour and public functions over implementation details.
- Keep database/API integration tests separate from fast unit tests; introduce a dedicated test database and cleanup strategy before adding them.

The default test command watches for changes. Use `npm run test:run` for a deterministic one-shot run.
