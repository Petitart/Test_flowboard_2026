import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CdkDropList, CdkDropListGroup, CdkDrag, CdkDragDrop } from '@angular/cdk/drag-drop';
import { HttpErrorResponse } from '@angular/common/http';
import { ApiService } from './api.service';
import { AuthService } from './auth.service';
import { Column, Task, TaskDraft } from './models';
import { TaskCard } from './task-card';
import { TaskForm } from './task-form';
import { LoginPage } from './login/login.page';

@Component({
  selector: 'app-root',
  imports: [FormsModule, CdkDropList, CdkDropListGroup, CdkDrag, TaskCard, TaskForm, LoginPage],
  templateUrl: './app.html',
})
export class App implements OnInit {
  private api = inject(ApiService);
  auth = inject(AuthService);

  tasks = signal<Task[]>([]);
  columns = signal<Column[]>([]);
  loading = signal(true);
  authReady = signal(false);
  authError = signal('');
  busy = signal(false);
  error = signal('');
  notice = signal('');
  dark = signal(localStorage.getItem('flowboard-theme') === 'dark');

  search = signal('');
  priority = signal('');
  label = signal('');
  formOpen = signal(false);
  editing = signal<Task | null>(null);
  initialColumn = signal(0);
  formError = signal('');

  columnEditor = signal(false);
  columnId = signal<number | null>(null);
  columnName = signal('');

  labels = computed(() => [...new Set(this.tasks().flatMap(task => task.labels))].sort());
  filterActive = computed(() => !!(this.search().trim() || this.priority() || this.label()));

  visibleTasks = computed(() => {
    const search = this.search().trim().toLowerCase();
    return this.tasks().filter(task => {
      const matchesText = (task.title + ' ' + task.description).toLowerCase().includes(search);
      return matchesText &&
        (!this.priority() || task.priority === this.priority()) &&
        (!this.label() || task.labels.includes(this.label()));
    });
  });

  doneCount = computed(() => this.tasks().filter(task => this.columns().some(column => column.id === task.column && column.is_done)).length);
  doneLabel = computed(() => {
    const columnName = this.columns().find(column => column.is_done)?.name.trim();
    return columnName && columnName.toLocaleLowerCase('fr-FR') !== 'terminé' ? columnName : 'Terminées';
  });
  inProgressTasks = computed(() => {
    const columnIds = new Set(this.columns()
      .filter(column => column.name.trim().toLocaleLowerCase('fr-FR') === 'en cours' && !column.is_done)
      .map(column => column.id));
    return this.tasks().filter(task => columnIds.has(task.column));
  });

  ngOnInit() {
    this.applyTheme();
    this.retryInitialization();
  }

  retryInitialization() {
    this.authError.set('');
    this.authReady.set(false);
    this.loading.set(true);
    this.initialize().catch(error => {
      this.authError.set(this.errorMessage(error));
      this.authReady.set(true);
      this.loading.set(false);
    });
  }

  private async initialize() {
    await this.auth.restoreSession();
    this.authReady.set(true);
    if (this.auth.user()) {
      await this.refresh();
    }
  }

  async onAuthenticated() {
    this.authReady.set(true);
    this.authError.set('');
    try {
      await this.refresh();
    } catch (error) {
      this.error.set(this.errorMessage(error));
    }
  }

  async logout() {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    try {
      await this.auth.logout();
      this.tasks.set([]);
      this.columns.set([]);
    } catch (error) {
      this.error.set(this.errorMessage(error));
    } finally {
      this.busy.set(false);
    }
  }

  async refresh() {
    try {
      const [columns, tasks] = await Promise.all([this.api.getColumns(), this.api.getTasks()]);
      this.columns.set(columns);
      this.tasks.set(tasks);
      if (this.label() && !this.labels().includes(this.label())) this.label.set('');
    } finally {
      this.loading.set(false);
    }
  }

  tasksFor(columnId: number) {
    return this.visibleTasks().filter(task => task.column === columnId);
  }

  countFor(columnId: number) {
    return this.tasks().filter(task => task.column === columnId).length;
  }

  countPriority(priority: string) {
    return this.tasks().filter(task => task.priority === priority).length;
  }

  isNamedColumn(column: Column, name: string) {
    return column.name.trim().toLocaleLowerCase('fr-FR') === name.toLocaleLowerCase('fr-FR');
  }

  clearFilters() {
    this.search.set('');
    this.priority.set('');
    this.label.set('');
  }

  toggleTheme() {
    this.dark.update(value => !value);

    localStorage.setItem('flowboard-theme', this.dark() ? 'dark' : 'light');
    this.applyTheme();
  }


  private applyTheme() {
    document.documentElement.classList.toggle('dark', this.dark());
  }

  openTask(columnId: number, task: Task | null = null) {
    this.editing.set(task);
    this.initialColumn.set(columnId);
    this.formError.set('');
    this.formOpen.set(true);
  }

  async saveTask(draft: TaskDraft) {
    if (this.busy()) return;
    this.busy.set(true);
    this.formError.set('');
    try {
      const task = this.editing();
      if (task) await this.api.updateTask(task.id, draft);
      else await this.api.createTask(draft);
      this.formOpen.set(false);
      await this.refresh();
      this.notice.set(task ? 'Tâche modifiée.' : 'Tâche créée.');
    } catch (error) {
      if (this.formOpen()) this.formError.set(this.errorMessage(error));
      else this.error.set(this.errorMessage(error));
    } finally {
      this.busy.set(false);
    }
  }

  deleteTask(task: Task) {
    if (confirm('Supprimer définitivement « ' + task.title + ' » ?')) {
      this.runAction(() => this.api.deleteTask(task.id), 'Tâche supprimée.');
    }
  }

  drop(event: CdkDragDrop<Task[]>, column: Column) {
    if (this.filterActive() || !event.isPointerOverContainer) return;
    if (event.previousContainer === event.container && event.previousIndex === event.currentIndex) return;
    const task: Task = event.item.data;
    this.runAction(() => this.api.moveTask(task.id, column.id, event.currentIndex), 'Ordre enregistré.');
  }

  moveBy(task: Task, direction: number) {
    const cards = this.tasksFor(task.column);
    const index = cards.findIndex(card => card.id === task.id) + direction;
    if (index >= 0 && index < cards.length && !this.filterActive()) {
      this.runAction(() => this.api.moveTask(task.id, task.column, index), 'Ordre enregistré.');
    }
  }

  openColumn(column: Column | null = null) {
    this.columnId.set(column?.id ?? null);
    this.columnName.set(column?.name ?? '');
    this.columnEditor.set(true);
  }

  async saveColumn() {
    const name = this.columnName().trim();
    if (!name) return;
    const id = this.columnId();
    const success = await this.runAction(
      () => id === null ? this.api.createColumn(name) : this.api.renameColumn(id, name),
      id === null ? 'Colonne créée.' : 'Colonne renommée.',
    );
    if (success) this.columnEditor.set(false);
  }

  deleteColumn(column: Column) {
    if (confirm('Supprimer la colonne vide « ' + column.name + ' » ?')) {
      this.runAction(() => this.api.deleteColumn(column.id), 'Colonne supprimée.');
    }
  }

  async runAction(action: () => Promise<unknown>, message: string): Promise<boolean> {
    if (this.busy()) return false;
    this.busy.set(true);
    this.error.set('');
    this.notice.set('');
    try {
      await action();
      await this.refresh();
      this.notice.set(message);
      return true;
    } catch (error) {
      this.error.set(this.errorMessage(error));
      return false;
    } finally {
      this.busy.set(false);
    }
  }

  private errorMessage(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      if (error.status === 0 || error.status >= 500) return 'Impossible de joindre le serveur Django. Vérifie qu’il est démarré.';
      const data = error.error;
      if (data && typeof data === 'object') {
        return Object.values(data).flat().filter(value => typeof value === 'string').join(' ') || 'Vérifie les données saisies.';
      }
    }
    return 'Une erreur est survenue. Réessaie.';
  }
}
