import { vi } from 'vitest';

export const mockConnection = {
  beginTransaction: vi.fn().mockResolvedValue(undefined),
  execute:          vi.fn().mockResolvedValue([{ affectedRows: 1 }]),
  commit:           vi.fn().mockResolvedValue(undefined),
  rollback:         vi.fn().mockResolvedValue(undefined),
  release:          vi.fn(),
};

export const mockQuery    = vi.fn();
export const mockQueryOne = vi.fn();
export const mockExecute  = vi.fn().mockResolvedValue({ affectedRows: 1 });
export const mockPool     = {
  getConnection: vi.fn().mockResolvedValue(mockConnection),
};
