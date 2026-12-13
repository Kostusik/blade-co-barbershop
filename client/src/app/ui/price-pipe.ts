import { Pipe, type PipeTransform } from '@angular/core';

const format = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 2 });

@Pipe({ name: 'price' })
export class PricePipe implements PipeTransform {
  transform = (value: number) => `${format.format(value)} ₴`;
}
