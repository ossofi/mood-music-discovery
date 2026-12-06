import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { isCheckViolation, isForeignKeyViolation, isUniqueViolation } from './pg-errors';
import { migrate, selectMigrations, SqlRunner } from './migrator';

const FILES = [
  '001_schema.sql',
  '002_logic.sql',
  '003_roles.sql',
  '004_reference_data.sql',
  '005_test_data.sql',
  '006_tests.sql',
  '007_playlist_requested_limit.sql',
  '008_wikipedia_source.sql',
  '009_more_rock_genres.sql',
  '010_lyrics_links.sql',
  'README.md',
  'docker',
];

describe('selectMigrations', () => {
  it('skips roles, test script and non-migration files, and demo data by default', () => {
    expect(selectMigrations(FILES, false).map((m) => m.version)).toEqual([
      '001',
      '002',
      '004',
      '007',
      '008',
      '009',
      '010',
    ]);
  });
  it('includes demo data on request, in order', () => {
    expect(selectMigrations([...FILES].reverse(), true).map((m) => m.version)).toEqual([
      '001',
      '002',
      '004',
      '005',
      '007',
      '008',
      '009',
      '010',
    ]);
  });
});

describe('migrate', () => {
  async function dir() {
    const d = await mkdtemp(join(tmpdir(), 'mig-'));
    for (const f of FILES.filter((x) => x.endsWith('.sql'))) await writeFile(join(d, f), `-- ${f}`);
    return d;
  }
  const runner = (applied: string[]): SqlRunner & { executed: string[] } => {
    const executed: string[] = [];
    return {
      executed,
      appliedVersions: async () => new Set(applied),
      execute: async (sql) => void executed.push(sql),
    };
  };

  it('applies everything on an empty database', async () => {
    const r = runner([]);
    const report = await migrate(r, await dir(), false);
    expect(report.applied).toEqual([
      '001_schema.sql',
      '002_logic.sql',
      '004_reference_data.sql',
      '007_playlist_requested_limit.sql',
      '008_wikipedia_source.sql',
      '009_more_rock_genres.sql',
      '010_lyrics_links.sql',
    ]);
    expect(r.executed).toHaveLength(7);
  });

  it('applies only what is missing and recognises the 005-test version', async () => {
    const r = runner(['001', '002', '003', '004', '005-test']);
    const report = await migrate(r, await dir(), true);
    expect(report.applied).toEqual([
      '007_playlist_requested_limit.sql',
      '008_wikipedia_source.sql',
      '009_more_rock_genres.sql',
      '010_lyrics_links.sql',
    ]);
    expect(report.skipped).toEqual([
      '001_schema.sql',
      '002_logic.sql',
      '004_reference_data.sql',
      '005_test_data.sql',
    ]);
  });

  it('does nothing when up to date', async () => {
    const r = runner(['001', '002', '004', '007', '008', '009', '010']);
    expect((await migrate(r, await dir(), false)).applied).toEqual([]);
  });
});

describe('pg error helpers', () => {
  it('read the SQLSTATE from the driver error or from a wrapped one', () => {
    expect(isUniqueViolation({ code: '23505' })).toBe(true);
    expect(isUniqueViolation({ driverError: { code: '23505' } })).toBe(true);
    expect(isForeignKeyViolation({ code: '23503' })).toBe(true);
    expect(isCheckViolation({ code: '23514' })).toBe(true);
    expect(isCheckViolation({ code: '23505' })).toBe(false);
    expect(isUniqueViolation(null)).toBe(false);
    expect(isUniqueViolation('x')).toBe(false);
  });
});
