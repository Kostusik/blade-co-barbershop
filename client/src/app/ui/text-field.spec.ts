import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormControl, Validators } from '@angular/forms';
import { TextField } from './text-field';

@Component({
  imports: [TextField],
  template: `<app-text-field label="Price" type="number" [control]="price" />`,
})
class Host {
  price = new FormControl<number | null>(null, Validators.required);
}

describe('TextField', () => {
  it('writes numbers, not strings, for type="number"', () => {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const input: HTMLInputElement = fixture.nativeElement.querySelector('input');
    input.value = '450';
    input.dispatchEvent(new Event('input'));
    expect(fixture.componentInstance.price.value).toBe(450);
  });

  it('links the error message to the field after blur', async () => {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const input: HTMLInputElement = fixture.nativeElement.querySelector('input');
    input.dispatchEvent(new Event('blur'));
    await fixture.whenStable();
    const error = fixture.nativeElement.querySelector(`#${input.getAttribute('aria-describedby')}`);
    expect(error.textContent).toBe('Price is required.');
  });
});
