#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/27b45a18389a920a76a9964b16035972fc4ce2796b3bffbb626f42525f60c19e/contract';
import endContract from '../../snapshots/27b45a18389a920a76a9964b16035972fc4ce2796b3bffbb626f42525f60c19e/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/6b643320882528b31f0bab06f446b07244bbf3e3b0cf4bafb03ca65d208df8d3/contract';
import startContract from '../../snapshots/6b643320882528b31f0bab06f446b07244bbf3e3b0cf4bafb03ca65d208df8d3/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.addColumn({
        schema: 'public',
        table: 'org_units',
        column: col('reg_no_ranges', 'text', { codecRef: { codecId: 'pg/text@1' } }),
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
