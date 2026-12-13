import type { FormGroup } from '@angular/forms';
import type { ApiError } from '../core/api-error';

/** Shows server-side field errors under their inputs. Returns true if at least one field matched. */
export function applyServerErrors(form: FormGroup, error: ApiError): boolean {
  let matched = false;
  for (const [name, message] of Object.entries(error.fields)) {
    const control = form.get(name);
    if (!control) continue;
    control.setErrors({ server: message });
    control.markAsTouched();
    matched = true;
  }
  return matched;
}

/** Reveals every error and moves focus to the first invalid field. Returns false when the form cannot be sent. */
export function readyToSubmit(form: FormGroup, host: HTMLElement): boolean {
  form.markAllAsTouched();
  if (form.valid) return true;
  setTimeout(() => host.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
  return false;
}
