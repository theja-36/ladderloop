import type { Todo } from "@reactive-resume/resume/linkedin-coach-plans";
import { Trans } from "@lingui/react/macro";
import { Checkbox } from "@reactive-resume/ui/components/checkbox";
import { CopyButton, useWeekTicks } from "./coach-shared";
import { todoText } from "./coach-text";

function Step({ todo, done, onToggle }: { todo: Todo; done: boolean; onToggle: () => void }) {
	const text = todoText(todo);
	const inputId = `todo-${todo.id}`;
	return (
		<li className="flex gap-3 card p-4">
			<Checkbox id={inputId} checked={done} onCheckedChange={onToggle} className="mt-0.5" />
			<div className="grid min-w-0 flex-1 gap-1.5">
				<label
					htmlFor={inputId}
					className={`text-[15px]/[22px] font-medium ${done ? "text-ink-3 line-through" : "text-ink"}`}
				>
					{text.title}
				</label>
				<p className="text-[13px]/[19px] text-ink-2">{text.detail}</p>
				{text.copy && <CopyButton text={text.copy} label={`${text.title}`} />}
			</div>
		</li>
	);
}

/**
 * A few small steps for this week. They are things the person does on LinkedIn themselves: lol posts nothing and messages
 * nobody. Ticks are kept in this browser, keyed by week, with no profile text.
 */
export function TodosPanel({ todos, week }: { todos: Todo[]; week: string }) {
	const { ticked, toggle } = useWeekTicks(week);
	const done = todos.filter((todo) => ticked.includes(todo.id)).length;
	return (
		<div className="grid gap-3">
			<p className="text-[13px]/[18px] text-ink-3" role="status">
				<Trans>
					{done} of {todos.length} done this week. A new list comes next Monday.
				</Trans>
			</p>
			<ul data-stagger className="grid gap-3">
				{todos.map((todo) => (
					<Step key={todo.id} todo={todo} done={ticked.includes(todo.id)} onToggle={() => toggle(todo.id)} />
				))}
			</ul>
		</div>
	);
}
