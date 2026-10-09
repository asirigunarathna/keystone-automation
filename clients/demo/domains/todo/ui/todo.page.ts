import { TodoPageBase } from './todo.generated';

/** Business actions for the todo screen; locators live in todo.screen.json (generated, never edited). */
export class TodoPage extends TodoPageBase {
  async add(...titles: string[]): Promise<void> {
    for (const title of titles) {
      await this.newTodo.fill(title);
      await this.newTodo.press('Enter');
    }
  }

  item(title: string) {
    return this.items.filter({ hasText: title });
  }

  async complete(title: string): Promise<void> {
    await this.item(title).getByRole('checkbox').check();
  }
}
