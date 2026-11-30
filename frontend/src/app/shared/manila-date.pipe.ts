import { Pipe, PipeTransform } from '@angular/core';
import { formatManila } from './format';

@Pipe({ name: 'manilaDate' })
export class ManilaDatePipe implements PipeTransform {
  transform(instant: string, withTime = true): string {
    return formatManila(instant, withTime);
  }
}
