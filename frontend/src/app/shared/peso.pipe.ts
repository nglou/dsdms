import { Pipe, PipeTransform } from '@angular/core';
import { formatPeso } from './format';

@Pipe({ name: 'peso' })
export class PesoPipe implements PipeTransform {
  transform(v: number | null): string {
    return formatPeso(v);
  }
}
