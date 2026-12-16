import { Pipe, PipeTransform } from '@angular/core';
import { formatPrice } from '../utils/price';

@Pipe({
  name: 'price',
  standalone: true
})
export class PricePipe implements PipeTransform {
  transform(value: number | null | undefined): string {
    return value === null || value === undefined ? '' : formatPrice(value);
  }
}
