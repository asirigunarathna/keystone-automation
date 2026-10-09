import type { WebFixtures } from '@framework';
import { TodoRecordPage } from '../ui/todorecord.page';

/** completes a recorded task: converted from a recording (#107); rename methods to business language as you review. */
export class CompletesARecordedTaskFlow {
  private constructor(private readonly screen: TodoRecordPage) {}

  static async open(openPage: WebFixtures['openPage']): Promise<CompletesARecordedTaskFlow> {
    return new CompletesARecordedTaskFlow(await openPage(TodoRecordPage));
  }

  clickWhatNeedsToBeDone(): Promise<void> {
    return this.screen.whatNeedsToBeDone.click();
  }

  fillWhatNeedsToBeDone(value: string): Promise<void> {
    return this.screen.whatNeedsToBeDone.fill(value);
  }

  pressWhatNeedsToBeDone(value: string): Promise<void> {
    return this.screen.whatNeedsToBeDone.press(value);
  }

  checkToggleTodo(): Promise<void> {
    return this.screen.toggleTodo.check();
  }

  get todoTitle() {
    return this.screen.todoTitle;
  }

  get toggleTodo() {
    return this.screen.toggleTodo;
  }
}
