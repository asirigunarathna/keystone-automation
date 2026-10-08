import type { WebFixtures } from '@framework';
import { TodoPage } from '../ui/todo.page';

/** Business actions on the todo list; tests assert on the state it exposes. */
export class TodoFlow {
  private constructor(private readonly todo: TodoPage) {}

  static async open(openPage: WebFixtures['openPage']): Promise<TodoFlow> {
    return new TodoFlow(await openPage(TodoPage));
  }

  addItems(...titles: string[]): Promise<void> {
    return this.todo.add(...titles);
  }

  complete(title: string): Promise<void> {
    return this.todo.complete(title);
  }

  get items() {
    return this.todo.items;
  }

  item(title: string) {
    return this.todo.item(title);
  }
}
