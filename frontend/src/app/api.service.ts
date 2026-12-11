import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { Column, Task, TaskDraft, UserAccount, UserRole } from './models';

@Injectable({ providedIn: 'root' })
export class ApiService {
  private http = inject(HttpClient);
  private url = '/api/';

  getTasks() {
    return firstValueFrom(this.http.get<Task[]>(this.url + 'tasks/'));
  }

  getColumns() {
    return firstValueFrom(this.http.get<Column[]>(this.url + 'columns/'));
  }

  createTask(task: TaskDraft) {
    return firstValueFrom(this.http.post<Task>(this.url + 'tasks/', task));
  }

  updateTask(id: number, task: TaskDraft) {
    return firstValueFrom(this.http.put<Task>(this.url + 'tasks/' + id + '/', task));
  }

  deleteTask(id: number) {
    return firstValueFrom(this.http.delete(this.url + 'tasks/' + id + '/'));
  }

  moveTask(id: number, column: number, index: number) {
    return firstValueFrom(this.http.post(this.url + 'tasks/' + id + '/move/', { column, index }));
  }

  createColumn(name: string) {
    return firstValueFrom(this.http.post<Column>(this.url + 'columns/', { name }));
  }

  renameColumn(id: number, name: string) {
    return firstValueFrom(this.http.patch<Column>(this.url + 'columns/' + id + '/', { name }));
  }

  deleteColumn(id: number) {
    return firstValueFrom(this.http.delete(this.url + 'columns/' + id + '/'));
  }
  updatePresence() {
    return firstValueFrom(this.http.post<void>(this.url + 'auth/presence/', {}));
  }

  moveColumn(id: number, index: number) {
    return firstValueFrom(this.http.post(this.url + 'columns/' + id + '/move/', { index }));
  }

    createUser(username: string, password: string, role: UserRole) {
      return firstValueFrom(this.http.post<UserAccount>(this.url + 'users/', { username, password, role }));
    }

    getUsers() {
      return firstValueFrom(this.http.get<UserAccount[]>(this.url + 'users/'));
    }

    updateUserRole(id: number, role: UserRole) {
      return firstValueFrom(this.http.patch<UserAccount>(this.url + 'users/' + id + '/', { role }));
    }
}
