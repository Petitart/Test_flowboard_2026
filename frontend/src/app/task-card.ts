import { Component, Input, Output, EventEmitter } from '@angular/core';
import { DatePipe } from '@angular/common';
import { CdkDragHandle } from '@angular/cdk/drag-drop';
import { Task, labelColor, today } from './models';

@Component({
  selector: 'app-task-card',
  imports: [DatePipe, CdkDragHandle],
  template: `
    <article class="task-card">
      <div class="card-head">
        <span class="priority" [class]="'priority priority-' + task.priority">
          <span class="priority-dot"></span> {{ task.priority }}
        </span>
        <span class="drag-handle" cdkDragHandle aria-hidden="true" title="Déplacer la carte">⠿</span>
      </div>
      <h3>{{ task.title }}</h3>
      @if (task.description) {
        <p class="description">{{ task.description }}</p>
      }
      <div class="tags">
        @for (label of task.labels; track label) {
          <span [class]="'tag ' + color(label)">{{ label }}</span>
        }
      </div>
      <div class="card-date" [class.late]="overdue">
        Échéance : {{ task.due_date | date:'dd/MM/yyyy' }}
        @if (overdue) { <strong> · En retard</strong> }
      </div>
      <div class="card-actions">
        <button class="text-button" type="button" (click)="edit.emit(task)" [disabled]="busy"
                [attr.aria-label]="'Modifier ' + task.title">Modifier</button>
        <button class="text-button danger-text" type="button" (click)="remove.emit(task)" [disabled]="busy"
                [attr.aria-label]="'Supprimer ' + task.title">Supprimer</button>
        <span class="card-order">
          <button type="button" class="icon-button" [disabled]="!canUp || busy"
                  (click)="reorder.emit(-1)" [attr.aria-label]="'Monter ' + task.title">↑</button>
          <button type="button" class="icon-button" [disabled]="!canDown || busy"
                  (click)="reorder.emit(1)" [attr.aria-label]="'Descendre ' + task.title">↓</button>
        </span>
      </div>
    </article>
  `,
})
export class TaskCard {
  @Input({ required: true }) task!: Task;
  @Input() done = false;
  @Input() busy = false;
  @Input() canUp = false;
  @Input() canDown = false;
  @Output() edit = new EventEmitter<Task>();
  @Output() remove = new EventEmitter<Task>();
  @Output() reorder = new EventEmitter<number>();

  color = labelColor;

  get overdue() {
    return !this.done && this.task.due_date < today();
  }
}