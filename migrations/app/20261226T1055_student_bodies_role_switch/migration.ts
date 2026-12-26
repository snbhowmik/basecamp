#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/6b643320882528b31f0bab06f446b07244bbf3e3b0cf4bafb03ca65d208df8d3/contract';
import endContract from '../../snapshots/6b643320882528b31f0bab06f446b07244bbf3e3b0cf4bafb03ca65d208df8d3/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/c097a30b34703d48e04a63de53abb928aa864661db6a352c3e8b3d8e9f6b0d30/contract';
import startContract from '../../snapshots/c097a30b34703d48e04a63de53abb928aa864661db6a352c3e8b3d8e9f6b0d30/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col, lit, sql } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.dropCheckConstraint({
        schema: 'public',
        table: 'org_units',
        constraint: 'org_units_kind_check_f9f19312',
      }),
      this.addColumn({
        schema: 'public',
        table: 'roles',
        column: col('is_active', 'bool', {
          notNull: true,
          default: lit(true),
          codecRef: { codecId: 'pg/bool@1' },
        }),
      }),
      this.addCheckConstraint({
        schema: 'public',
        table: 'org_units',
        constraint: 'org_units_kind_check_74ee8246',
        expression: sql`"kind" IN ('INSTITUTION', 'FACULTY', 'SCHOOL', 'DEPARTMENT', 'PROGRAMME', 'BATCH', 'SECTION', 'CLUB', 'STUDENT_BODY', 'OFFICE')`,
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
