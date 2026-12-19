import { Pipe, PipeTransform } from '@angular/core';
import { Drill, Space } from '../models/drill';

/**
 * El filtro de la lista. Recibe dos cosas:
 *  1. lo que se escribe en el buscador → busca en el nombre, el objetivo y el fundamento
 *  2. el espacio del desplegable       → vacío = todos
 *
 * Se usa así: drills | drillFilter : texto : espacio
 */
@Pipe({ name: 'drillFilter' })
export class DrillFilterPipe implements PipeTransform {
  transform(drills: readonly Drill[], search = '', space: Space | '' = ''): Drill[] {
    const term = normalize(search.trim());

    return drills.filter((d) => {
      const matchesText = !term || normalize(`${d.name} ${d.objective} ${d.focus ?? ''}`).includes(term);
      const matchesSpace = !space || d.space === space;
      return matchesText && matchesSpace;
    });
  }
}

/** Quita mayúsculas y acentos, para que "Défense" y "defense" sean lo mismo. */
function normalize(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');
}
