/**
 * Cypress support for the Keystone bridge (#72): steps with expected results and metrics with
 * budgets, sent to the plugin through cy.task. Import it from the Cypress support file:
 *   import '@keystone/runtime/cypress/support';
 * Runs in the browser bundle: no Node or Keystone imports here.
 */
/* eslint-disable @typescript-eslint/no-namespace */
interface MetricOptions {
  unit?: string;
  max?: number;
  min?: number;
}

declare global {
  namespace Cypress {
    // Same type parameters as Cypress's own declaration, so the two merge in a client project.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any, @typescript-eslint/no-unused-vars
    interface Chainable<Subject = any> {
      /** A step with its expected result; a failure inside it records expected vs actual. */
      step(title: string, expected?: string, body?: () => void): Chainable<null>;
      /** A measured value with its budget, for gates and trends. */
      metric(name: string, value: number, options?: MetricOptions): Chainable<null>;
    }
  }
}

declare const Cypress: {
  Commands: { add(name: string, fn: (...args: never[]) => unknown): void };
  currentTest: { titlePath: string[] };
  currentRetry: number;
};
declare const cy: {
  task(name: string, arg: unknown, options?: { log: boolean }): unknown;
  then(fn: () => unknown): unknown;
};

const where = () => ({ test: Cypress.currentTest.titlePath, attempt: Cypress.currentRetry });

// Times are taken when the commands run, not when they are queued.
const event = (e: object) =>
  cy.then(() => cy.task('keystone:step', { ...where(), ...e, at: Date.now() }, { log: false }));

Cypress.Commands.add('step', (title: string, expected?: string, body?: () => void) => {
  event({ title, expected, event: 'start' });
  if (body) cy.then(() => body());
  event({ title, event: 'end' });
});

Cypress.Commands.add('metric', (name: string, value: number, options: MetricOptions = {}) => {
  const { unit = 'ms', max, min } = options;
  const budget = max === undefined && min === undefined ? undefined : { max, min };
  cy.task(
    'keystone:metric',
    { ...where(), metric: { name, value, unit, ...(budget ? { budget } : {}) } },
    { log: false },
  );
});

export {};
