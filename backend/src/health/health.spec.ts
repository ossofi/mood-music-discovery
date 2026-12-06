import { AppConfig } from '../config/app-config';
import { DatabaseProbe, HealthService } from './health.service';

const config = { version: '1.2.3' } as AppConfig;

describe('HealthService', () => {
  it('reports ok when the database answers', async () => {
    const probe = { ping: jest.fn(async () => undefined) } as unknown as DatabaseProbe;
    expect(await new HealthService(probe, config).check()).toEqual({
      status: 'ok',
      database: 'up',
      version: '1.2.3',
    });
  });
  it('reports degraded when it does not', async () => {
    const probe = {
      ping: jest.fn().mockRejectedValue(new Error('down')),
    } as unknown as DatabaseProbe;
    expect(await new HealthService(probe, config).check()).toEqual({
      status: 'degraded',
      database: 'down',
      version: '1.2.3',
    });
  });
});
