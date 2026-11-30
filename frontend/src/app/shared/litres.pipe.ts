import { Pipe, PipeTransform } from '@angular/core';
import { formatLitres } from './format';

@Pipe({ name: 'litres' })
export class LitresPipe implements PipeTransform {
  transform(v: number): string {
    return formatLitres(v);
  }
}
