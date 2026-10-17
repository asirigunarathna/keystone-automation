// ADR 0019 reference scenario in Cypress (#72): its results prove the bridge's parity level.
describe('scenario', () => {
  it('conformance passes @smoke @req:REQ-1 @tc:TC-1', () => {
    cy.step('Open the order', 'The order is shown', () => cy.wrap('order').should('eq', 'order'));
    cy.metric('conformance.page-ready', 120, { unit: 'ms', max: 1000 });
  });
  it('conformance fails', () => {
    cy.step('Check the total', 'Total 10', () => cy.wrap('Total 9').should('eq', 'Total 10'));
  });
  it.skip('conformance skips', () => {});
  it('conformance retries', () => {
    cy.wrap(Cypress.currentRetry).should('eq', 1);
  });
});
