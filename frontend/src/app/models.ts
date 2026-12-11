export type Priority = 'basse' | 'moyenne' | 'haute';

export interface Column {
  id: number;
  name: string;
  position: number;
  is_done: boolean;
}

export type UserRole = 'admin' | 'member';

export interface UserAccount {
  id: number;
  username: string;
  role: UserRole;
  is_online: boolean;
}

export interface TaskDraft {
  title: string;
  description: string;
  priority: Priority;
  due_date: string;
  labels: string[];
  column: number;
}

export interface Task extends TaskDraft {
  id: number;
  position: number;
}

export function today(): string {
  const date = new Date();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

export function labelColor(label: string): string {
  let total = 0;
  for (const character of label.toLowerCase()) {
    total += character.charCodeAt(0);
  }
  return 'tag-' + (total % 5);
}
