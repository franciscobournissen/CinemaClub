import { Pipe, PipeTransform } from '@angular/core';

// Antepone "Sala" al nombre salvo que ya lo incluya: "1" → "Sala 1", "Sala 1" → "Sala 1".
export function roomLabel(name: string): string {
  return /^sala\b/i.test(name) ? name : `Sala ${name}`;
}

@Pipe({
  name: 'roomLabel',
  standalone: true
})
export class RoomLabelPipe implements PipeTransform {
  transform(name: string | null | undefined): string {
    return name ? roomLabel(name) : '';
  }
}
