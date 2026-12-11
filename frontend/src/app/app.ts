import { Component, ElementRef, OnDestroy, OnInit, ViewChild, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CdkDropList, CdkDropListGroup, CdkDrag, CdkDragDrop } from '@angular/cdk/drag-drop';
import { HttpErrorResponse } from '@angular/common/http';
import { ApiService } from './api.service';
import { AuthService } from './auth.service';
import { Column, Task, TaskDraft, UserAccount, UserRole } from './models';
import { TaskCard } from './task-card';
import { TaskForm } from './task-form';
import { LoginPage } from './login/login.page';

function normalizeSearchText(value: string) {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('fr-FR');
}

function searchWords(value: string) {
  return normalizeSearchText(value).match(/[\p{L}\p{N}]+/gu) ?? [];
}

function matchesSearchText(text: string, query: string) {
  const queryWords = searchWords(query);
  if (!queryWords.length) return true;

  const textWords = searchWords(text);
  return queryWords.every(queryWord => textWords.some(textWord => textWord.startsWith(queryWord)));
}

type DeleteConfirmation =
  | { kind: 'task'; task: Task }
  | { kind: 'column'; column: Column };

@Component({
  selector: 'app-root',
  imports: [FormsModule, CdkDropList, CdkDropListGroup, CdkDrag, TaskCard, TaskForm, LoginPage],
  templateUrl: './app.html',
})
export class App implements OnInit, OnDestroy {
  private api = inject(ApiService);
  auth = inject(AuthService);
  private accountDialogElement: HTMLDialogElement | null = null;
  private usersDialogElement: HTMLDialogElement | null = null;
  private deleteDialogElement: HTMLDialogElement | null = null;
  private presenceTimer: number | null = null;
  private usersRefreshTimer: number | null = null;
  private presenceRequestInProgress = false;
  private managedUsersRequestInProgress = false;

  @ViewChild('accountDialog')
  set accountDialog(ref: ElementRef<HTMLDialogElement> | undefined) {
    this.accountDialogElement = ref?.nativeElement ?? null;
    if (this.accountDialogElement && !this.accountDialogElement.open) {
      this.accountDialogElement.showModal();
    }
  }

  @ViewChild('usersDialog')
  set usersDialog(ref: ElementRef<HTMLDialogElement> | undefined) {
    this.usersDialogElement = ref?.nativeElement ?? null;
    if (this.usersDialogElement && !this.usersDialogElement.open) {
      this.usersDialogElement.showModal();
    }
  }

  @ViewChild('deleteDialog')
  set deleteDialog(ref: ElementRef<HTMLDialogElement> | undefined) {
    this.deleteDialogElement = ref?.nativeElement ?? null;
    if (this.deleteDialogElement && !this.deleteDialogElement.open) {
      this.deleteDialogElement.showModal();
    }
  }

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
  accountMenuOpen = signal(false);
  usersOpen = signal(false);
  managedUsers = signal<UserAccount[]>([]);
  userRoleDrafts = signal<Record<number, UserRole>>({});
  managedUsername = signal('');
  managedPassword = signal('');
  managedRole = signal<UserRole>('member');
  userManagerError = signal('');
  deleteConfirmation = signal<DeleteConfirmation | null>(null);

  labels = computed(() => [...new Set(this.tasks().flatMap(task => task.labels))].sort());
  filterActive = computed(() => !!(this.search().trim() || this.priority() || this.label()));

  visibleTasks = computed(() => {
    const search = this.search().trim();
    return this.tasks().filter(task => {
      const matchesText = matchesSearchText(task.title + ' ' + task.description, search);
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

  ngOnDestroy() {
    this.stopPresenceHeartbeat();
    this.stopManagedUsersRefresh();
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
      this.startPresenceHeartbeat();
      await this.refresh();
    }
  }

  async onAuthenticated() {
    this.authReady.set(true);
    this.authError.set('');
    this.startPresenceHeartbeat();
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
      this.stopPresenceHeartbeat();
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

  async toggleUserManager() {
    const opening = !this.usersOpen();
    if (opening) {
      this.usersOpen.set(true);
      this.startManagedUsersRefresh();
      await this.loadManagedUsers(true);
    } else {
      this.closeUserManager();
    }
  }

  closeAccountMenu() {
    if (this.accountDialogElement?.open) this.accountDialogElement.close();
    else this.accountMenuOpen.set(false);
  }

  onAccountDialogClose() {
    this.accountMenuOpen.set(false);
  }

  closeAccountDialogOnBackdrop(event: MouseEvent) {
    if (event.target === this.accountDialogElement) this.closeAccountMenu();
  }

  closeUserManager() {
    if (this.usersDialogElement?.open) this.usersDialogElement.close();
    else {
      this.usersOpen.set(false);
      this.stopManagedUsersRefresh();
    }
  }

  onUsersDialogClose() {
    this.usersOpen.set(false);
    this.stopManagedUsersRefresh();
  }

  closeUsersDialogOnBackdrop(event: MouseEvent) {
    if (event.target === this.usersDialogElement) this.closeUserManager();
  }

  async loadManagedUsers(resetRoleDrafts = false) {
    if (this.managedUsersRequestInProgress) return;
    this.managedUsersRequestInProgress = true;
    this.userManagerError.set('');
    try {
      this.managedUsers.set(await this.api.getUsers());
      if (resetRoleDrafts) this.userRoleDrafts.set({});
    } catch (error) {
      this.userManagerError.set(this.errorMessage(error));
    } finally {
      this.managedUsersRequestInProgress = false;
    }
  }

  private startPresenceHeartbeat() {
    if (this.presenceTimer !== null) return;
    void this.sendPresenceHeartbeat();
    this.presenceTimer = window.setInterval(() => {
      void this.sendPresenceHeartbeat();
    }, 30_000);
  }

  private stopPresenceHeartbeat() {
    if (this.presenceTimer === null) return;
    window.clearInterval(this.presenceTimer);
    this.presenceTimer = null;
  }

  private async sendPresenceHeartbeat() {
    if (this.presenceRequestInProgress || !this.auth.user()) return;
    this.presenceRequestInProgress = true;
    try {
      await this.api.updatePresence();
    } catch (error) {
      this.error.set(this.errorMessage(error));
    } finally {
      this.presenceRequestInProgress = false;
    }
  }

  private startManagedUsersRefresh() {
    if (this.usersRefreshTimer !== null) return;
    this.usersRefreshTimer = window.setInterval(() => {
      if (this.usersOpen()) void this.loadManagedUsers();
    }, 30_000);
  }

  private stopManagedUsersRefresh() {
    if (this.usersRefreshTimer === null) return;
    window.clearInterval(this.usersRefreshTimer);
    this.usersRefreshTimer = null;
  }

  displayedUserRole(user: UserAccount): UserRole {
    return this.userRoleDrafts()[user.id] ?? user.role;
  }

  setUserRoleDraft(user: UserAccount, role: UserRole) {
    this.userRoleDrafts.update(drafts => {
      const updated = { ...drafts };
      if (role === user.role) delete updated[user.id];
      else updated[user.id] = role;
      return updated;
    });
  }

  async createManagedUser() {
    const username = this.managedUsername().trim();
    if (!username || this.managedPassword().length < 8 || this.busy()) return;

    this.busy.set(true);
    this.userManagerError.set('');
    try {
      const user = await this.api.createUser({
        username,
        password: this.managedPassword(),
        role: this.managedRole(),
      });
      this.managedUsers.update(users => [...users, user].sort((a, b) => a.username.localeCompare(b.username)));
      this.managedUsername.set('');
      this.managedPassword.set('');
      this.managedRole.set('member');
      this.notice.set(`Le compte ${user.username} a été créé.`);
    } catch (error) {
      this.userManagerError.set(this.errorMessage(error));
    } finally {
      this.busy.set(false);
    }
  }

  async saveManagedUserRole(user: UserAccount) {
    const role = this.userRoleDrafts()[user.id];
    if (!role || this.busy()) return;

    this.busy.set(true);
    this.userManagerError.set('');
    try {
      const updatedUser = await this.api.updateUserRole(user.id, role);
      this.managedUsers.update(users => users.map(current => current.id === user.id ? updatedUser : current));
      this.userRoleDrafts.update(drafts => {
        const updated = { ...drafts };
        delete updated[user.id];
        return updated;
      });
      this.notice.set(`Le rôle de ${user.username} a été modifié.`);
      this.closeUserManager();
    } catch (error) {
      this.userManagerError.set(this.errorMessage(error));
    } finally {
      this.busy.set(false);
    }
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
    this.deleteConfirmation.set({ kind: 'task', task });
  }

  closeDeleteConfirmation() {
    if (this.deleteDialogElement?.open) this.deleteDialogElement.close();
    else this.deleteConfirmation.set(null);
  }

  onDeleteDialogClose() {
    this.deleteConfirmation.set(null);
  }

  closeDeleteDialogOnBackdrop(event: MouseEvent) {
    if (event.target === this.deleteDialogElement) this.closeDeleteConfirmation();
  }

  confirmDeletion() {
    const confirmation = this.deleteConfirmation();
    if (!confirmation || this.busy()) return;

    this.closeDeleteConfirmation();
    if (confirmation.kind === 'task') {
      void this.runAction(() => this.api.deleteTask(confirmation.task.id), 'Tâche supprimée.');
    } else {
      void this.runAction(() => this.api.deleteColumn(confirmation.column.id), 'Colonne supprimée.');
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
    this.deleteConfirmation.set({ kind: 'column', column });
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
