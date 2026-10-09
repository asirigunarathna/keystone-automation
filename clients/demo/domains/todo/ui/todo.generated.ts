// Generated from todo.screen.json by Keystone (npm run ui -- gen); do not edit — edit the definition and regenerate.
import { BasePage, readyElement, screenElement, type ScreenDefinition } from '@framework';

export const TODO_PAGE_SCREEN: ScreenDefinition = {
  name: 'TodoPage',
  path: './',
  ready: 'newTodo',
  elements: {
    newTodo: {
      placeholder: 'What needs to be done?',
      fallbacks: [
        {
          role: 'textbox',
          name: 'What needs to be done?',
        },
      ],
    },
    items: {
      testId: 'todo-item',
      many: true,
      optional: true,
    },
    clearCompleted: {
      role: 'button',
      name: 'Clear completed',
      optional: true,
    },
  },
};

/** Locators for TodoPage; business actions belong in the TodoPage wrapper. */
export abstract class TodoPageBase extends BasePage {
  static readonly screen = TODO_PAGE_SCREEN;
  static readonly screenSource = 'clients/demo/domains/todo/ui/todo.screen.json';
  protected readonly path = './';
  /** placeholder "What needs to be done?", 1 fallback(s) */
  get newTodo() {
    return screenElement(this.page, TODO_PAGE_SCREEN, 'newTodo');
  }
  /** testId "todo-item", many, optional */
  get items() {
    return screenElement(this.page, TODO_PAGE_SCREEN, 'items');
  }
  /** role button "Clear completed", optional */
  get clearCompleted() {
    return screenElement(this.page, TODO_PAGE_SCREEN, 'clearCompleted');
  }
  protected get readyIndicator() {
    return readyElement(this.page, TODO_PAGE_SCREEN);
  }
}
