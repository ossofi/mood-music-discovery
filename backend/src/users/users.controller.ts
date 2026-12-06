import { Body, Controller, Delete, Get, HttpCode, Patch } from '@nestjs/common';
import { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/current-user.decorator';
import { UserDto } from './user.mapper';
import { UpdateUserDto } from './users.dto';
import { UsersService } from './users.service';

@Controller('users/me')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get()
  getMe(@CurrentUser() user: AuthenticatedUser): Promise<UserDto> {
    return this.users.getMe(user.userId);
  }

  @Patch()
  updateMe(@CurrentUser() user: AuthenticatedUser, @Body() dto: UpdateUserDto): Promise<UserDto> {
    return this.users.updateMe(user.userId, dto);
  }

  @Delete()
  @HttpCode(204)
  deleteMe(@CurrentUser() user: AuthenticatedUser): Promise<void> {
    return this.users.deleteMe(user);
  }

  @Delete('history')
  @HttpCode(204)
  deleteHistory(@CurrentUser() user: AuthenticatedUser): Promise<void> {
    return this.users.deleteHistory(user.userId);
  }
}
