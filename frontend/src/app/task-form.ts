import { Component, Input, Output, EventEmitter, ViewChild, ElementRef, AfterViewInit, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Column, Task, TaskDraft, Priority, today } from './models';

@Component({
  selector: 'app-task-form',
  imports: [FormsModule],
  template: `
    <dialog #dialog aria-labelledby="form-title" (cancel)="cancelDialog($event)">
      <form #form="ngForm" (ngSubmit)="submit()" class="task-form">
        <div class="dialog-header">
          <div>
            <p class="small-caption">FLOWBOARD</p>
            <h2 id="form-title">{{ task ? 'Modifier la tâche' : 'Nouvelle tâche' }}</h2>
          </div>
          <button type="button" class="icon-button close" (click)="cancel.emit()" [disabled]="busy" aria-label="Fermer">×</button>
        </div>
        <label for="title">Titre *</label>
        <input id="title" name="title" [(ngModel)]="title" required maxlength="150" autofocus placeholder="Ex. Préparer une maquette">
        <label for="description">Description</label>
        <textarea id="description" name="description" [(ngModel)]="description" rows="3" placeholder="Détails facultatifs"></textarea>
        <div class="form-row">
          <div>
            <label for="priority">Priorité *</label>
            <select id="priority" name="priority" [(ngModel)]="priority" required>
              <option value="basse">Basse</option>
              <option value="moyenne">Moyenne</option>
              <option value="haute">Haute</option>
            </select>
          </div>
          <div>
            <label for="due_date">Date limite *</label>
            <input id="due_date" name="dueDate" type="date" [(ngModel)]="dueDate" required>
          </div>
        </div>
        <label for="column">Colonne *</label>
        <select id="column" name="column" [(ngModel)]="column" required>
          @for (item of columns; track item.id) {
            <option [ngValue]="item.id">{{ item.name }}</option>
          }
        </select>
        <label for="labels">Étiquettes *</label>
        <input id="labels" name="labels" [(ngModel)]="labelsText" required placeholder="Design, Frontend" aria-describedby="label-help">
        <small id="label-help">Sépare les étiquettes par une virgule (8 maximum, 30 caractères chacune).</small>
        @if (localError || error) {
          <p class="form-error" role="alert">{{ localError || error }}</p>
        }
        <div class="dialog-actions">
          <button type="button" class="secondary-button" (click)="cancel.emit()" [disabled]="busy">Annuler</button>
          <button type="submit" class="primary-button" [disabled]="form.invalid || busy">{{ busy ? 'Enregistrement…' : 'Enregistrer' }}</button>
        </div>
      </form>
    </dialog>
  `,
})
export class TaskForm implements OnInit, AfterViewInit {
  @Input() task: Task | null = null;
  @Input({ required: true }) columns: Column[] = [];
  @Input() initialColumn = 0;
  @Input() error = '';
  @Input() busy = false;
  @Output() save = new EventEmitter<TaskDraft>();
  @Output() cancel = new EventEmitter<void>();
  @ViewChild('dialog') dialog!: ElementRef<HTMLDialogElement>;

  title = '';
  description = '';
  priority: Priority = 'moyenne';
  dueDate = today();
  column = 0;
  labelsText = '';
  localError = '';

  ngOnInit() {
    this.column = this.initialColumn || this.columns[0]?.id || 0;
    if (this.task) {
      this.title = this.task.title;
      this.description = this.task.description;
      this.priority = this.task.priority;
      this.dueDate = this.task.due_date;
      this.labelsText = this.task.labels.join(', ');
      this.column = this.task.column;
    }
  }

  ngAfterViewInit() {
    this.dialog.nativeElement.showModal();
  }

  cancelDialog(event: Event) {
    event.preventDefault();
    if (!this.busy) this.cancel.emit();
  }

  submit() {
    const labels = [...new Set(this.labelsText.split(',').map(label => label.trim()).filter(Boolean))];
    this.localError = '';
    if (!this.title.trim() || !this.dueDate || !this.column) {
      this.localError = 'Complète les champs obligatoires.';
      return;
    }
    if (labels.length < 1 || labels.length > 8 || labels.some(label => label.length > 30)) {
      this.localError = 'Ajoute 1 à 8 étiquettes de 30 caractères maximum.';
      return;
    }
    this.save.emit({
      title: this.title.trim(),
      description: this.description.trim(),
      priority: this.priority,
      due_date: this.dueDate,
      labels,
      column: this.column,
    });
  }
}
