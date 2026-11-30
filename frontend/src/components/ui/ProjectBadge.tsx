import React from 'react';
import { FolderKanban } from 'lucide-react';
import { Project, ProjectColor } from '../../types';

export const PROJECT_COLORS: ProjectColor[] = ['indigo', 'emerald', 'amber', 'rose', 'sky', 'violet'];

export const projectChip: Record<ProjectColor, string> = {
  indigo: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-500/10 dark:text-indigo-300',
  emerald: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300',
  amber: 'bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300',
  rose: 'bg-rose-50 text-rose-700 dark:bg-rose-500/10 dark:text-rose-300',
  sky: 'bg-sky-50 text-sky-700 dark:bg-sky-500/10 dark:text-sky-300',
  violet: 'bg-violet-50 text-violet-700 dark:bg-violet-500/10 dark:text-violet-300',
};

export const projectDot: Record<ProjectColor, string> = {
  indigo: 'bg-indigo-500', emerald: 'bg-emerald-500', amber: 'bg-amber-500',
  rose: 'bg-rose-500', sky: 'bg-sky-500', violet: 'bg-violet-500',
};

/** Small colored chip with a project's name. */
export default function ProjectBadge({ project }: { project?: Project | null }) {
  if (!project) return null;
  return (
    <span dir="auto" className={`chip ${projectChip[project.color] ?? projectChip.indigo}`}>
      <FolderKanban className="h-3 w-3" /> {project.name}
    </span>
  );
}
