import { Component, ElementRef, OnDestroy, OnInit, ViewChild, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CdkDropList, CdkDrag, CdkDragDrop, CdkDragHandle } from '@angular/cdk/drag-drop';
import { HttpErrorResponse } from '@angular/common/http';
import { ApiService } from './api.service';
import { AuthService } from './auth.service';
import { Column, Task, TaskDraft, UserAccount, UserRole } from './models';
import { TaskCard } from './task-card';
import { TaskForm } from './task-form';
import { LoginPage } from './login/login.page';

type DeleteConfirmation =
  | { kind: 'task'; task: Task }
  | { kind: 'column'; column: Column };

@Component({
  selector: 'app-root',
  imports: [FormsModule, CdkDropList, CdkDrag, CdkDragHandle, TaskCard, TaskForm, LoginPage],
  templateUrl: './app.html',
})
export class App implements OnInit, OnDestroy {
  private api = inject(ApiService);
  private deleteDialogElement: HTMLDialogElement | null = null;
  auth = inject(AuthService);
  private presenceTimer: ReturnType<typeof setInterval> | null = null;
  private presencePending = false;
  private usersPollPending = false;
  columnListIds = computed(() => this.columns().map(column => 'cards-' + column.id));
  readonly acceptsColumn = (drag: CdkDrag) => drag.data?.kind === 'column';
  readonly acceptsTask = (drag: CdkDrag) => drag.data?.kind !== 'column';

  ngOnDestroy() {
    this.stopPresence();
  }

  private startPresence() {
    this.stopPresence();
    void this.refreshPresence();
    this.presenceTimer = setInterval(() => void this.refreshPresence(), 30000);
  }

  private stopPresence() {
    if (this.presenceTimer !== null) clearInterval(this.presenceTimer);
    this.presenceTimer = null;
  }

  private async refreshPresence() {
    const user = this.auth.user();
    if (!user || this.presencePending) return;
    this.presencePending = true;
    try {
      await this.api.updatePresence();
      if (this.auth.user()?.id === user.id && user.role === 'admin' &&
          this.accountDialog?.nativeElement.open && !this.usersLoading() &&
          !this.busy() && !this.usersPollPending) {
        this.usersPollPending = true;
        try {
          const users = await this.api.getUsers();
          if (this.auth.user()?.id === user.id && !this.busy() && !this.usersLoading()) {
            this.managedUsers.update(current => current.map(item => {
              const latest = users.find(value => value.id === item.id);
              return latest ? { ...item, is_online: latest.is_online } : item;
            }));
          }
        } finally {
          this.usersPollPending = false;
        }
      }
    } catch {
      // A temporary network failure must not interrupt the board.
    } finally {
      this.presencePending = false;
    }
  }

  @ViewChild('deleteDialog')
  set deleteDialog(ref: ElementRef<HTMLDialogElement> | undefined) {
    this.deleteDialogElement = ref?.nativeElement ?? null;
    if (this.deleteDialogElement && !this.deleteDialogElement.open) {
      this.deleteDialogElement.showModal();
    }
  }

  @ViewChild('accountDialog') accountDialog!: ElementRef<HTMLDialogElement>;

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
  deleteConfirmation = signal<DeleteConfirmation | null>(null);
  newUsername = signal('');
  newPassword = signal('');
  newUserRole = signal<UserRole>('member');
  accountError = signal('');
  accountNotice = signal('');
  managedUsers = signal<UserAccount[]>([]);
  userRoleDrafts = signal<Record<number, UserRole>>({});
  usersLoading = signal(false);
  usersError = signal('');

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
      this.startPresence();
      await this.refresh();
    }
  }

  async onAuthenticated() {
    this.authReady.set(true);
    this.authError.set('');
    this.startPresence();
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
      this.stopPresence();
      this.managedUsers.set([]);
      this.userRoleDrafts.set({});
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

  columnTitleColor(column: Column): string | null {
    if (column.is_done ||
        this.isNamedColumn(column, 'À faire') ||
        this.isNamedColumn(column, 'En cours') ||
        this.isNamedColumn(column, 'En attente') ||
        this.isNamedColumn(column, 'Terminé')) {
      return null;
    }

    const hue = Math.round((column.id * 137.508) % 360);
    const saturation = this.dark() ? 82 : 68;
    const lightness = this.dark() ? 72 : 42;
    return `hsl(${hue} ${saturation}% ${lightness}%)`;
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

  async openAccountDialog() {
    if (!this.accountDialog.nativeElement.open) {
      this.accountDialog.nativeElement.showModal();
    }
    this.accountError.set('');
    try {
      await this.auth.restoreSession();
    } catch (error) {
      this.accountError.set(this.errorMessage(error));
      return;
    }
    if (this.auth.user()?.role === 'admin') {
      await this.loadManagedUsers();
    }
  }

  closeAccountDialog() {
    this.accountDialog.nativeElement.close();
  }

  closeAccountDialogOnBackdrop(event: MouseEvent) {
    if (event.target === this.accountDialog.nativeElement) this.closeAccountDialog();
  }

  setNewUserRole(role: UserRole) {
    this.newUserRole.set(role);
  }

  async createManagedUser() {
    const username = this.newUsername().trim();
    const password = this.newPassword();
    if (this.busy() || this.auth.user()?.role !== 'admin' || !username || password.length < 8) return;

    this.busy.set(true);
    this.accountError.set('');
    this.accountNotice.set('');
    try {
      const user = await this.api.createUser(username, password, this.newUserRole());
      this.managedUsers.update(users => [...users, user].sort((a, b) => a.username.localeCompare(b.username)));
      this.userRoleDrafts.update(drafts => ({ ...drafts, [user.id]: user.role }));
      this.newUsername.set('');
      this.newPassword.set('');
      this.newUserRole.set('member');
      this.accountNotice.set('Compte créé avec succès.');
    } catch (error) {
      this.accountError.set(this.errorMessage(error));
    } finally {
      this.busy.set(false);
    }
  }

  async loadManagedUsers() {
    if (this.auth.user()?.role !== 'admin') return;

    this.usersLoading.set(true);
    this.usersError.set('');
    try {
      const users = await this.api.getUsers();
      this.managedUsers.set(users);
      this.userRoleDrafts.set(
        users.reduce<Record<number, UserRole>>((drafts, user) => {
          drafts[user.id] = user.role;
          return drafts;
        }, {}),
      );
    } catch (error) {
      this.usersError.set(this.errorMessage(error));
    } finally {
      this.usersLoading.set(false);
    }
  }

  roleDraftFor(user: UserAccount) {
    return this.userRoleDrafts()[user.id] ?? user.role;
  }

  hasRoleChanged(user: UserAccount) {
    return this.roleDraftFor(user) !== user.role;
  }

  setUserRoleDraft(user: UserAccount, role: UserRole) {
    if (user.id === this.auth.user()?.id && role !== 'admin') return;
    this.userRoleDrafts.update(drafts => ({ ...drafts, [user.id]: role }));
  }

  async saveManagedUserRole(user: UserAccount) {
    const role = this.roleDraftFor(user);
    if (this.busy() || this.auth.user()?.role !== 'admin' || role === user.role) return;

    this.busy.set(true);
    this.usersError.set('');
    this.accountNotice.set('');
    try {
      const updatedUser = await this.api.updateUserRole(user.id, role);
      this.managedUsers.update(users => users.map(item => item.id === updatedUser.id ? updatedUser : item));
      this.userRoleDrafts.update(drafts => {
        const nextDrafts = { ...drafts };
        delete nextDrafts[user.id];
        return nextDrafts;
      });
      this.accountNotice.set(`Rôle de ${updatedUser.username} modifié.`);
    } catch (error) {
      this.usersError.set(this.errorMessage(error));
    } finally {
      this.busy.set(false);
    }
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
    if (this.busy() || this.filterActive() || !event.isPointerOverContainer || !this.acceptsTask(event.item)) return;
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
  dropColumn(event: CdkDragDrop<Column[]>) {
    if (this.busy() || !event.isPointerOverContainer ||
        event.previousContainer !== event.container ||
        event.previousIndex === event.currentIndex) return;
    const column = this.columns()[event.previousIndex];
    if (!column || event.item.data?.kind !== 'column') return;
    void this.runAction(() => this.api.moveColumn(column.id, event.currentIndex), 'Ordre des colonnes enregistré.');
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
