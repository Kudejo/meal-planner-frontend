import type { DietIssue, MenuEntry, NeedType } from '../api/types';
import { Icon } from './icons';

const CONFLICT_LABEL: Record<NeedType, string> = {
  allergy: 'Allergy conflict', diet: 'Diet conflict', dislike: 'Dislike',
};
const RANK: Record<NeedType, number> = { allergy: 0, diet: 1, dislike: 2 };

/** Each issue carries an icon, a label in words and the API's message, so colour is only extra. */
export function IssueList({ issues }: { issues: DietIssue[] }) {
  if (issues.length === 0) return null;
  const sorted = [...issues].sort((a, b) =>
    Number(a.severity === 'warning') - Number(b.severity === 'warning') || RANK[a.type] - RANK[b.type]);
  return (
    <ul className="space-y-1.5">
      {sorted.map((issue) => {
        const isConflict = issue.severity === 'conflict';
        return (
          <li
            key={`${issue.userId}-${issue.type}-${issue.need}`}
            className={`flex items-start gap-2 rounded-sm px-2 py-1.5 text-sm ${isConflict ? 'bg-tomato text-white' : 'border border-butter-ink/50 bg-butter-tint text-butter-ink'}`}
          >
            <Icon name={isConflict ? 'alert' : 'thumbDown'} className="mt-px size-5" />
            <span className="min-w-0 wrap-anywhere">
              <strong className="block font-bold">{CONFLICT_LABEL[issue.type]}</strong>
              {issue.message}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

export const NoKnownConflicts = () => (
  <p className="flex items-center gap-1.5 text-sm text-soft"><Icon name="check" className="size-4" /> No known conflicts</p>
);

const NotChecked = ({ reason }: { reason: string }) => (
  <p className="flex items-start gap-1.5 text-sm text-soft">
    <Icon name="question" className="mt-0.5 size-4" /> <span><strong>Not checked:</strong> {reason}</span>
  </p>
);

/** An empty issue list means "no known conflicts" only if something was actually compared. */
export function EntryDietStatus({ entry }: { entry: MenuEntry }) {
  if (!entry.recipe) return <NotChecked reason="no recipe" />;
  if (entry.attendeeIds?.length === 0) return <NotChecked reason="nobody is down to eat" />;
  if (entry.dietaryIssues.length === 0) return <NoKnownConflicts />;
  return <IssueList issues={entry.dietaryIssues} />;
}

export const LabelReminder = ({ className = '' }: { className?: string }) => (
  <p className={`text-sm text-soft ${className}`}>
    <strong className="text-ink">Always check the label.</strong> These checks only compare ingredient
    names with what people have told us, so they can miss things.
  </p>
);

export function DietTags({ tags }: { tags: string[] }) {
  if (tags.length === 0) return null;
  return (
    <ul aria-label="Diet tags" className="flex flex-wrap gap-1.5">
      {tags.map((tag) => (
        <li key={tag} className="rounded-sm bg-leaf-tint px-2 py-0.5 text-sm text-leaf-dark">{tag}</li>
      ))}
    </ul>
  );
}
