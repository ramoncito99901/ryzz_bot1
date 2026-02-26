import { Controller, Post, HttpCode, HttpStatus, Logger } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { BirthdayService } from './services/birthday.service';
import { DiscordService } from './discord.service';

@ApiTags('Birthday')
@Controller('birthday')
export class BirthdayController {
  private readonly logger = new Logger(BirthdayController.name);

  constructor(
    private birthdayService: BirthdayService,
    private discordService: DiscordService,
  ) {}

  @Post('check')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Check and send birthday messages to users (called by cron job)' })
  @ApiResponse({ status: 200, description: 'Birthday check completed' })
  async checkBirthdays() {
    try {
      await this.birthdayService.checkBirthdays(this.discordService.getClient());
      this.logger.log('✅ Birthday check completed');
      return { success: true, message: 'Birthday check completed' };
    } catch (error) {
      this.logger.error(`Error checking birthdays: ${error.message}`);
      return { success: false, error: error.message };
    }
  }
}
