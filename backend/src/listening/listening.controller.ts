import { Body, Controller, Headers, Post } from '@nestjs/common';
import { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/current-user.decorator';
import { ValidationFailedError } from '../common/errors';
import { ListeningEventDto } from './listening.dto';
import { ListeningEventDto as ListeningEventResponse, ListeningService } from './listening.service';

const IDEMPOTENCY_KEY_MAX_LENGTH = 128;

@Controller('listening-events')
export class ListeningController {
  constructor(private readonly listening: ListeningService) {}

  @Post()
  record(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: ListeningEventDto,
    @Headers('idempotency-key') idempotencyKey?: string,
  ): Promise<ListeningEventResponse> {
    if (
      idempotencyKey !== undefined &&
      (idempotencyKey === '' || idempotencyKey.length > IDEMPOTENCY_KEY_MAX_LENGTH)
    ) {
      throw new ValidationFailedError([
        { field: 'Idempotency-Key', message: 'Must be 1 to 128 characters.' },
      ]);
    }
    return this.listening.record(user.userId, dto, idempotencyKey);
  }
}
