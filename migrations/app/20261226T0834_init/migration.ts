#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/4d11c81efc2708c4626d635d34d14d9782492fb06ba1b5d7c44b983b585b960e/contract';
import endContract from '../../snapshots/4d11c81efc2708c4626d635d34d14d9782492fb06ba1b5d7c44b983b585b960e/contract.json' with { type: 'json' };
import {
  Migration,
  MigrationCLI,
  checkExpression,
  col,
  fn,
  lit,
  primaryKey,
  rawSql,
  sql,
} from '@prisma/orm-postgres/migration';

export default class M extends Migration<never, End> {
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createSchema({ schema: 'public' }),
      this.createTable({
        schema: 'public',
        table: 'audit_logs',
        columns: [
          col('acted_as_id', 'uuid', { codecRef: { codecId: 'pg/uuid@1' } }),
          col('action', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('actor_id', 'uuid', { codecRef: { codecId: 'pg/uuid@1' } }),
          col('at', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('detail', 'jsonb', { codecRef: { codecId: 'pg/jsonb@1' } }),
          col('entity_id', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('entity_type', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('ip', 'text', { codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'invites',
        columns: [
          col('accepted_at', 'timestamptz(3)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('created_at', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('designation', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('email', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('emailed_at', 'timestamptz(3)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('expires_at', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('fet_id', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('invited_by_id', 'uuid', { codecRef: { codecId: 'pg/uuid@1' } }),
          col('name', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('org_unit_id', 'uuid', { codecRef: { codecId: 'pg/uuid@1' } }),
          col('revoked_at', 'timestamptz(3)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('role_id', 'uuid', { codecRef: { codecId: 'pg/uuid@1' } }),
          col('scope_unit_id', 'uuid', { codecRef: { codecId: 'pg/uuid@1' } }),
          col('token_hash', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'org_units',
        columns: [
          col('code', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('created_at', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('end_year', 'int4', { codecRef: { codecId: 'pg/int4@1' } }),
          col('id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('is_active', 'bool', {
            notNull: true,
            default: lit(true),
            codecRef: { codecId: 'pg/bool@1' },
          }),
          col('kind', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('name', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('parent_id', 'uuid', { codecRef: { codecId: 'pg/uuid@1' } }),
          col('path', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('reg_no_prefix', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('start_year', 'int4', { codecRef: { codecId: 'pg/int4@1' } }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression(
            'org_units_kind_check_f9f19312',
            sql`"kind" IN ('INSTITUTION', 'FACULTY', 'SCHOOL', 'DEPARTMENT', 'PROGRAMME', 'BATCH', 'SECTION', 'CLUB', 'OFFICE')`,
          ),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'otp_codes',
        columns: [
          col('attempts', 'int4', {
            notNull: true,
            default: lit(0),
            codecRef: { codecId: 'pg/int4@1' },
          }),
          col('code_hash', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('consumed_at', 'timestamptz(3)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('created_at', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('email', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('expires_at', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('payload', 'jsonb', { codecRef: { codecId: 'pg/jsonb@1' } }),
          col('purpose', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression(
            'otp_codes_purpose_check_c67122b1',
            sql`"purpose" IN ('REGISTER', 'RESET')`,
          ),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'request_categories',
        columns: [
          col('classification', 'text', {
            notNull: true,
            default: lit('OTHER'),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('description', 'text', {
            notNull: true,
            default: lit(''),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('fields', 'jsonb', {
            notNull: true,
            default: fn(sql`'[]'::jsonb`),
            codecRef: { codecId: 'pg/jsonb@1' },
          }),
          col('id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('is_active', 'bool', {
            notNull: true,
            default: lit(true),
            codecRef: { codecId: 'pg/bool@1' },
          }),
          col('kind', 'text', {
            notNull: true,
            default: lit('DECISION'),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('name', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('needs_dates', 'bool', {
            notNull: true,
            default: lit(false),
            codecRef: { codecId: 'pg/bool@1' },
          }),
          col('parent_id', 'uuid', { codecRef: { codecId: 'pg/uuid@1' } }),
          col('sort_order', 'int4', {
            notNull: true,
            default: lit(0),
            codecRef: { codecId: 'pg/int4@1' },
          }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression(
            'request_categories_classification_check_aca1ec69',
            sql`"classification" IN ('TECH', 'NON_TECH', 'OTHER')`,
          ),
          checkExpression(
            'request_categories_kind_check_6748e88c',
            sql`"kind" IN ('DECISION', 'LOG')`,
          ),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'request_events',
        columns: [
          col('acted_as_id', 'uuid', { codecRef: { codecId: 'pg/uuid@1' } }),
          col('actor_id', 'uuid', { codecRef: { codecId: 'pg/uuid@1' } }),
          col('created_at', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('note', 'text', {
            notNull: true,
            default: lit(''),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('request_id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('type', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('visibility', 'text', {
            notNull: true,
            default: lit('PUBLIC'),
            codecRef: { codecId: 'pg/text@1' },
          }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression(
            'request_events_visibility_check_bd8170c8',
            sql`"visibility" IN ('PUBLIC', 'INTERNAL')`,
          ),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'request_steps',
        columns: [
          col('acted_as_id', 'uuid', { codecRef: { codecId: 'pg/uuid@1' } }),
          col('acted_at', 'timestamptz(3)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('acted_by_id', 'uuid', { codecRef: { codecId: 'pg/uuid@1' } }),
          col('id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('note', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('participation', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('position', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('request_id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('role_id', 'uuid', { codecRef: { codecId: 'pg/uuid@1' } }),
          col('status', 'text', {
            notNull: true,
            default: lit('WAITING'),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('unit_id', 'uuid', { codecRef: { codecId: 'pg/uuid@1' } }),
          col('user_id', 'uuid', { codecRef: { codecId: 'pg/uuid@1' } }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression(
            'request_steps_participation_check_ee95d86d',
            sql`"participation" IN ('APPROVE', 'NOTIFY')`,
          ),
          checkExpression(
            'request_steps_status_check_ff96ee64',
            sql`"status" IN ('WAITING', 'PENDING', 'APPROVED', 'REJECTED', 'CHANGES_REQUESTED', 'NOTIFIED', 'CANCELLED')`,
          ),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'requests',
        columns: [
          col('applicant_id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('category_id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('closed_at', 'timestamptz(3)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('created_at', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('details', 'text', {
            notNull: true,
            default: lit(''),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('fields', 'jsonb', {
            notNull: true,
            default: fn(sql`'{}'::jsonb`),
            codecRef: { codecId: 'pg/jsonb@1' },
          }),
          col('from_date', 'date', { codecRef: { codecId: 'pg/date-string@1' } }),
          col('id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('number', 'SERIAL', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('status', 'text', {
            notNull: true,
            default: lit('PENDING'),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('title', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('to_date', 'date', { codecRef: { codecId: 'pg/date-string@1' } }),
          col('unit_path', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('updated_at', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression(
            'requests_status_check_82ecd841',
            sql`"status" IN ('PENDING', 'CHANGES_REQUESTED', 'APPROVED', 'REJECTED', 'WITHDRAWN', 'LOGGED')`,
          ),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'role_assignments',
        columns: [
          col('created_at', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('created_by_id', 'uuid', { codecRef: { codecId: 'pg/uuid@1' } }),
          col('id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('org_unit_id', 'uuid', { codecRef: { codecId: 'pg/uuid@1' } }),
          col('role_id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('user_id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('valid_from', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('valid_until', 'timestamptz(3)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'role_permissions',
        columns: [
          col('permission', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('role_id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
        ],
        constraints: [primaryKey(['role_id', 'permission'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'roles',
        columns: [
          col('created_at', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('description', 'text', {
            notNull: true,
            default: lit(''),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('name', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'sessions',
        columns: [
          col('acting_assignment_id', 'uuid', { codecRef: { codecId: 'pg/uuid@1' } }),
          col('created_at', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('expires_at', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('ip', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('token_hash', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('user_agent', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('user_id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'settings',
        columns: [
          col('key', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('value', 'jsonb', { notNull: true, codecRef: { codecId: 'pg/jsonb@1' } }),
        ],
        constraints: [primaryKey(['key'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'users',
        columns: [
          col('created_at', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('designation', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('email', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('fet_id', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('is_super_admin', 'bool', {
            notNull: true,
            default: lit(false),
            codecRef: { codecId: 'pg/bool@1' },
          }),
          col('kind', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('last_login_at', 'timestamptz(3)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('name', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('org_unit_id', 'uuid', { codecRef: { codecId: 'pg/uuid@1' } }),
          col('password_hash', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('reg_no', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('status', 'text', {
            notNull: true,
            default: lit('ACTIVE'),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('username', 'text', { codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression('users_kind_check_684cbcc7', sql`"kind" IN ('STUDENT', 'STAFF')`),
          checkExpression('users_status_check_56c81764', sql`"status" IN ('ACTIVE', 'DISABLED')`),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'workflow_steps',
        columns: [
          col('category_id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('participation', 'text', {
            notNull: true,
            default: lit('APPROVE'),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('position', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('role_id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression(
            'workflow_steps_participation_check_ee95d86d',
            sql`"participation" IN ('APPROVE', 'NOTIFY')`,
          ),
        ],
      }),
      this.addUnique({
        schema: 'public',
        table: 'invites',
        constraint: 'invites_token_hash_key',
        columns: ['token_hash'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'org_units',
        constraint: 'org_units_parent_id_code_key',
        columns: ['parent_id', 'code'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'org_units',
        constraint: 'org_units_path_key',
        columns: ['path'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'request_steps',
        constraint: 'request_steps_request_id_position_key',
        columns: ['request_id', 'position'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'requests',
        constraint: 'requests_number_key',
        columns: ['number'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'roles',
        constraint: 'roles_name_key',
        columns: ['name'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'sessions',
        constraint: 'sessions_token_hash_key',
        columns: ['token_hash'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'users',
        constraint: 'users_email_key',
        columns: ['email'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'users',
        constraint: 'users_fet_id_key',
        columns: ['fet_id'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'users',
        constraint: 'users_reg_no_key',
        columns: ['reg_no'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'users',
        constraint: 'users_username_key',
        columns: ['username'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'workflow_steps',
        constraint: 'workflow_steps_category_id_position_key',
        columns: ['category_id', 'position'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'audit_logs',
        index: 'audit_logs_actor_id_at_idx_ce8d02b6',
        columns: ['actor_id', 'at'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'audit_logs',
        index: 'audit_logs_at_idx_a7b89566',
        columns: ['at'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'audit_logs',
        index: 'audit_logs_entity_type_entity_id_idx_4cde03a1',
        columns: ['entity_type', 'entity_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'invites',
        index: 'invites_email_idx_46df9cad',
        columns: ['email'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'org_units',
        index: 'org_units_parent_id_idx_ab33b399',
        columns: ['parent_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'otp_codes',
        index: 'otp_codes_email_purpose_idx_b70b67d3',
        columns: ['email', 'purpose'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'request_categories',
        index: 'request_categories_parent_id_idx_ab33b399',
        columns: ['parent_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'request_events',
        index: 'request_events_request_id_created_at_idx_d3e88873',
        columns: ['request_id', 'created_at'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'request_events',
        index: 'request_events_request_id_idx_0aa129e0',
        columns: ['request_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'request_steps',
        index: 'request_steps_request_id_idx_0aa129e0',
        columns: ['request_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'request_steps',
        index: 'request_steps_status_role_id_unit_id_idx_6a1ac48e',
        columns: ['status', 'role_id', 'unit_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'request_steps',
        index: 'request_steps_status_user_id_idx_7db12301',
        columns: ['status', 'user_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'requests',
        index: 'requests_applicant_id_created_at_idx_71d3ecba',
        columns: ['applicant_id', 'created_at'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'requests',
        index: 'requests_applicant_id_idx_692f8762',
        columns: ['applicant_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'requests',
        index: 'requests_category_id_idx_da7213d4',
        columns: ['category_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'requests',
        index: 'requests_status_created_at_idx_1bbe8adf',
        columns: ['status', 'created_at'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'role_assignments',
        index: 'role_assignments_org_unit_id_idx_fda28dce',
        columns: ['org_unit_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'role_assignments',
        index: 'role_assignments_role_id_idx_d9467c50',
        columns: ['role_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'role_assignments',
        index: 'role_assignments_role_id_org_unit_id_idx_34112164',
        columns: ['role_id', 'org_unit_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'role_assignments',
        index: 'role_assignments_user_id_idx_6c952402',
        columns: ['user_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'role_permissions',
        index: 'role_permissions_role_id_idx_d9467c50',
        columns: ['role_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'sessions',
        index: 'sessions_user_id_idx_6c952402',
        columns: ['user_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'users',
        index: 'users_org_unit_id_idx_fda28dce',
        columns: ['org_unit_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'workflow_steps',
        index: 'workflow_steps_category_id_idx_da7213d4',
        columns: ['category_id'],
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'org_units',
        foreignKey: {
          name: 'org_units_parent_id_fkey',
          columns: ['parent_id'],
          references: { schema: 'public', table: 'org_units', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'request_categories',
        foreignKey: {
          name: 'request_categories_parent_id_fkey',
          columns: ['parent_id'],
          references: { schema: 'public', table: 'request_categories', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'request_events',
        foreignKey: {
          name: 'request_events_request_id_fkey',
          columns: ['request_id'],
          references: { schema: 'public', table: 'requests', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'request_steps',
        foreignKey: {
          name: 'request_steps_request_id_fkey',
          columns: ['request_id'],
          references: { schema: 'public', table: 'requests', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'requests',
        foreignKey: {
          name: 'requests_applicant_id_fkey',
          columns: ['applicant_id'],
          references: { schema: 'public', table: 'users', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'requests',
        foreignKey: {
          name: 'requests_category_id_fkey',
          columns: ['category_id'],
          references: { schema: 'public', table: 'request_categories', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'role_assignments',
        foreignKey: {
          name: 'role_assignments_org_unit_id_fkey',
          columns: ['org_unit_id'],
          references: { schema: 'public', table: 'org_units', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'role_assignments',
        foreignKey: {
          name: 'role_assignments_role_id_fkey',
          columns: ['role_id'],
          references: { schema: 'public', table: 'roles', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'role_assignments',
        foreignKey: {
          name: 'role_assignments_user_id_fkey',
          columns: ['user_id'],
          references: { schema: 'public', table: 'users', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'role_permissions',
        foreignKey: {
          name: 'role_permissions_role_id_fkey',
          columns: ['role_id'],
          references: { schema: 'public', table: 'roles', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'sessions',
        foreignKey: {
          name: 'sessions_user_id_fkey',
          columns: ['user_id'],
          references: { schema: 'public', table: 'users', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'users',
        foreignKey: {
          name: 'users_org_unit_id_fkey',
          columns: ['org_unit_id'],
          references: { schema: 'public', table: 'org_units', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'workflow_steps',
        foreignKey: {
          name: 'workflow_steps_category_id_fkey',
          columns: ['category_id'],
          references: { schema: 'public', table: 'request_categories', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
      rawSql({
        id: 'trigger.audit_logs.append_only',
        label: 'Make "audit_logs" append-only',
        operationClass: 'additive',
        target: { id: 'postgres' },
        precheck: [],
        execute: [
          {
            description: 'create the function that rejects changes',
            sql: `CREATE OR REPLACE FUNCTION "public".reject_audit_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'audit_logs is append-only';
END $$`,
          },
          {
            description: 'attach it to the table',
            sql: `CREATE TRIGGER audit_logs_append_only BEFORE UPDATE OR DELETE OR TRUNCATE ON "public"."audit_logs" FOR EACH STATEMENT EXECUTE FUNCTION "public".reject_audit_change()`,
          },
        ],
        postcheck: [
          {
            description: 'the trigger exists',
            sql: `SELECT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'audit_logs_append_only' AND tgrelid = '"public"."audit_logs"'::regclass)`,
          },
        ],
      }),
      rawSql({
        id: 'index.subtree_prefix',
        label: 'Prefix indexes for subtree lookups on org paths',
        operationClass: 'additive',
        target: { id: 'postgres' },
        precheck: [],
        execute: [
          { description: 'org_units.path', sql: `CREATE INDEX org_units_path_prefix ON "public"."org_units" ("path" text_pattern_ops)` },
          { description: 'requests.unit_path', sql: `CREATE INDEX requests_unit_path_prefix ON "public"."requests" ("unit_path" text_pattern_ops, "created_at" DESC)` },
          { description: 'name search', sql: `CREATE INDEX users_lower_name ON "public"."users" (lower("name") text_pattern_ops)` },
        ],
        postcheck: [
          { description: 'indexes exist', sql: `SELECT count(*) = 3 FROM pg_indexes WHERE indexname IN ('org_units_path_prefix','requests_unit_path_prefix','users_lower_name')` },
        ],
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
