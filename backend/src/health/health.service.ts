import { Inject, Injectable } from '@nestjs/common';
import { APP_CONFIG, AppConfig } from '../config/app-config';

export interface HealthDto {
  status: 'ok' | 'degraded';
  database: 'up' | 'down';
  version: string;
}

/** Port for the database liveness probe. */
export abstract class DatabaseProbe {
  abstract ping(): Promise<void>;
}

@Injectable()
export class HealthService {
  constructor(
    private readonly probe: DatabaseProbe,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  async check(): Promise<HealthDto> {
    try {
      await this.probe.ping();
      return { status: 'ok', database: 'up', version: this.config.version };
    } catch {
      return { status: 'degraded', database: 'down', version: this.config.version };
    }
  }
}
