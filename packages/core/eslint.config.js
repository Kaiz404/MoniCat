import { sharedConfig } from '@repo/eslint-config/shared';

const hiddenClock =
  'Core has no hidden clock or zone: take a DayKey for today, or a Calendar from createCalendar(zone) to read an instant.';

/** @type {import("eslint").Linter.Config[]} */
export default [
  ...sharedConfig,
  {
    files: ['src/**/*.ts'],
    // occurred-at.ts tells the model the device's own local time and zone, so it reads them on purpose.
    ignores: ['**/*.test.ts', 'src/capture/occurred-at.ts'],
    rules: {
      'no-restricted-syntax': [
        'error',
        { selector: "NewExpression[callee.name='Date'][arguments.length=0]", message: hiddenClock },
        { selector: "CallExpression[callee.object.name='Date'][callee.property.name='now']", message: hiddenClock },
        {
          selector:
            'CallExpression[callee.property.name=/^get(FullYear|Month|Date|Day|Hours|Minutes|Seconds|TimezoneOffset)$/]',
          message: hiddenClock,
        },
      ],
    },
  },
];
