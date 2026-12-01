/**
 * @jest-environment node
 *
 * DB 연결 설정: timestamp 값을 UTC로 저장하고 읽도록 세션 시간대를 고정한다.
 */

const mockPostgres = jest.fn(() => ({}));

jest.mock('postgres', () => ({ __esModule: true, default: mockPostgres }));
jest.mock('drizzle-orm/postgres-js', () => ({ drizzle: jest.fn(() => ({})) }));

const DUMMY_URL = 'postgresql://localhost:5432/dummy';
const globalForDb = globalThis as typeof globalThis & { postgresClient?: unknown };

describe('DB 연결', () => {
  const originalUrl = process.env.DATABASE_URL;

  beforeEach(() => {
    delete globalForDb.postgresClient;
    process.env.DATABASE_URL = DUMMY_URL;
  });

  afterEach(() => {
    delete globalForDb.postgresClient;
    process.env.DATABASE_URL = originalUrl;
  });

  it('세션 시간대를 UTC로 지정해 연결한다', () => {
    jest.isolateModules(() => {
      require('@/server/db');
    });

    expect(mockPostgres).toHaveBeenCalledWith(DUMMY_URL, {
      connection: { TimeZone: 'UTC' },
    });
  });
});
