#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/c097a30b34703d48e04a63de53abb928aa864661db6a352c3e8b3d8e9f6b0d30/contract';
import endContract from '../../snapshots/c097a30b34703d48e04a63de53abb928aa864661db6a352c3e8b3d8e9f6b0d30/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/c1ca7a483922fcda896a0c2bd8b43bb2cdfd83c816df9ca14bf2acb2f720b94f/contract';
import startContract from '../../snapshots/c1ca7a483922fcda896a0c2bd8b43bb2cdfd83c816df9ca14bf2acb2f720b94f/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col, lit, rawSql } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.addColumn({
        schema: 'public',
        table: 'request_categories',
        column: col('files_days_approved', 'int4', {
          default: lit(7),
          codecRef: { codecId: 'pg/int4@1' },
        }),
      }),
      this.addColumn({
        schema: 'public',
        table: 'request_categories',
        column: col('files_days_declined', 'int4', {
          notNull: true,
          default: lit(3),
          codecRef: { codecId: 'pg/int4@1' },
        }),
      }),
      this.addColumn({
        schema: 'public',
        table: 'users',
        column: col('totp_last_step', 'int4', { codecRef: { codecId: 'pg/int4@1' } }),
      }),
      rawSql({
        id: 'data.request_categories.keep_files_to_days',
        label: 'Types that kept files keep them for good',
        operationClass: 'data',
        target: { id: 'postgres' },
        precheck: [],
        execute: [{ description: 'copy keep_files', sql: `UPDATE "public"."request_categories" SET "files_days_approved" = NULL, "files_days_declined" = 7 WHERE "keep_files"` }],
        postcheck: [],
      }),
      this.dropColumn({ schema: 'public', table: 'request_categories', column: 'keep_files' }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
