import { BasePage } from '@framework';

export class TodoPage extends BasePage {
  protected readonly path = './';
  readonly newTodo = this.page.getByPlaceholder('What needs to be done?');
  readonly items = this.page.getByTestId('todo-item');
  protected readonly readyIndicator = this.newTodo;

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
