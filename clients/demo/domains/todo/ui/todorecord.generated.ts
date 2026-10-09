// Generated from todorecord.screen.json by Keystone (npm run ui -- gen); do not edit — edit the definition and regenerate.
import { BasePage, readyElement, screenElement, type ScreenDefinition } from '@framework';

export const TODO_RECORD_PAGE_SCREEN: ScreenDefinition = {
  name: 'TodoRecordPage',
  path: '/todomvc/#/',
  ready: 'whatNeedsToBeDone',
  elements: {
    whatNeedsToBeDone: {
      placeholder: 'What needs to be done?',
    },
    todoTitle: {
      testId: 'todo-title',
      optional: true,
    },
    toggleTodo: {
      role: 'checkbox',
      name: 'Toggle Todo',
      optional: true,
    },
  },
};

/** Locators for TodoRecordPage; business actions belong in the TodoRecordPage wrapper. */
export abstract class TodoRecordPageBase extends BasePage {
  static readonly screen = TODO_RECORD_PAGE_SCREEN;
  static readonly screenSource = 'clients/demo/domains/todo/ui/todorecord.screen.json';
  protected readonly path = '/todomvc/#/';
  /** placeholder "What needs to be done?" */
  get whatNeedsToBeDone() {
    return screenElement(this.page, TODO_RECORD_PAGE_SCREEN, 'whatNeedsToBeDone');
  }
  /** testId "todo-title", optional */
  get todoTitle() {
    return screenElement(this.page, TODO_RECORD_PAGE_SCREEN, 'todoTitle');
  }
  /** role checkbox "Toggle Todo", optional */
  get toggleTodo() {
    return screenElement(this.page, TODO_RECORD_PAGE_SCREEN, 'toggleTodo');
  }
  protected get readyIndicator() {
    return readyElement(this.page, TODO_RECORD_PAGE_SCREEN);
  }
}
