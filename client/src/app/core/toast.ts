import { Injectable, signal } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class Toast {
  private timer?: ReturnType<typeof setTimeout>;
  readonly message = signal<string | null>(null);

  show(message: string) {
    clearTimeout(this.timer);
    this.message.set(message);
    this.timer = setTimeout(() => this.message.set(null), 5000);
  }
}
