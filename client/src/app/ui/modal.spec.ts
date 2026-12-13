import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Modal } from './modal';

@Component({
  imports: [Modal],
  template: `
    <app-modal heading="Test" (closed)="closed.set(true)">
      <form (submit)="submitted.set(true); $event.preventDefault()"><button>Save</button></form>
    </app-modal>
  `,
})
class Host {
  submitted = signal(false);
  closed = signal(false);
}

describe('Modal', () => {
  beforeAll(() => {
    // jsdom has no modal dialogs
    HTMLDialogElement.prototype.showModal ??= () => undefined;
  });

  it('does not block forms inside it from submitting', () => {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const button: HTMLButtonElement = fixture.nativeElement.querySelector('form button');
    const click = new MouseEvent('click', { bubbles: true, cancelable: true });
    button.dispatchEvent(click);
    expect(click.defaultPrevented).toBe(false);
  });
});
