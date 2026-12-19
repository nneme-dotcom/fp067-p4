import { Pipe, PipeTransform } from '@angular/core';
import { Drill, GROUPS, OTHER_GROUP } from '../models/drill';

/** Un bloque de la lista: el nombre del grupo y sus drills. */
export interface DrillBlock {
  name: string;
  drills: Drill[];
}

/**
 * Reparte los drills en sus grupos, en el orden de GROUPS.
 * Los que no tienen grupo van a "Other", al final. Los grupos vacíos no salen.
 *
 * Se usa así: drills | drillGroups
 */
@Pipe({ name: 'drillGroups' })
export class DrillGroupsPipe implements PipeTransform {
  transform(drills: readonly Drill[]): DrillBlock[] {
    const known: readonly string[] = GROUPS;
    const blocks: DrillBlock[] = [...GROUPS, OTHER_GROUP].map((name) => ({ name, drills: [] }));

    for (const drill of drills) {
      const index = drill.group ? known.indexOf(drill.group) : -1;
      blocks[index >= 0 ? index : blocks.length - 1].drills.push(drill);
    }

    return blocks.filter((block) => block.drills.length > 0);
  }
}
