import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../auth.service';

@Component({
  selector: 'app-login-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule],
  templateUrl: './login.page.html',
  styleUrl: './login.page.css',
})
export class LoginPage {
  private readonly auth = inject(AuthService);
  readonly authenticated = output<void>();
  readonly dark = input(false);
  readonly themeChange = output<void>();

  username = '';
  password = '';
  passwordConfirmation = '';
  readonly registration = signal(false);
  readonly busy = signal(false);
  readonly showPassword = signal(false);
  readonly error = signal('');

  switchMode(): void {
    if (this.busy()) return;
    this.registration.update(value => !value);
    this.password = '';
    this.passwordConfirmation = '';
    this.showPassword.set(false);
    this.error.set('');
  }

  async submit(): Promise<void> {
    if (this.busy()) return;
    this.error.set('');

    if (!this.username.trim() || !this.password) {
      this.error.set('Saisissez votre nom d’utilisateur et votre mot de passe.');
      return;
    }
    if (this.registration()) {
      if (/\s/.test(this.username.trim())) {
        this.error.set('Choisissez un nom d’utilisateur sans espace.');
        return;
      }
      if (this.password.length < 8) {
        this.error.set('Le mot de passe doit contenir au moins 8 caractères.');
        return;
      }
      if (this.password !== this.passwordConfirmation) {
        this.error.set('Les mots de passe ne correspondent pas.');
        return;
      }
    }

    this.busy.set(true);
    try {
      if (this.registration()) {
        await this.auth.register(this.username.trim(), this.password, this.passwordConfirmation);
      } else {
        await this.auth.login(this.username.trim(), this.password);
      }
      this.password = '';
      this.passwordConfirmation = '';
      this.authenticated.emit();
    } catch (error) {
      if (!this.registration()) this.password = '';
      this.error.set(this.getErrorMessage(error));
    } finally {
      this.busy.set(false);
    }
  }

  private getErrorMessage(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      if (error.status === 0 || error.status >= 500) {
        return 'Impossible de joindre le serveur Django. Vérifiez qu’il est démarré.';
      }
      if (error.status === 404) {
        return 'API d’inscription ou de connexion introuvable. Arrêtez l’ancien serveur et démarrez le backend de cette version.';
      }
      if (error.status === 403) {
        return 'La session de sécurité est bloquée. Ouvrez http://localhost:4200, actualisez la page et vérifiez que les cookies sont autorisés.';
      }
      const data = error.error;
      if (data && typeof data === 'object') {
        const messages = Object.values(data).flat().filter(value => typeof value === 'string');
        if (messages.length) return messages.join(' ');
      }
    }
    return 'Une erreur est survenue. Réessayez.';
  }
}
