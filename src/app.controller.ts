import { Controller, Get, Post } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { AppService } from './app.service';

@ApiTags('Health')
@Controller()
export class AppController {
  constructor(private readonly appService: AppService) {}

  @Get()
  @ApiOperation({ summary: 'Get service status' })
  @ApiResponse({ status: 200, description: 'Service is running' })
  getHello(): string {
    return this.appService.getHello();
  }

  @Get('health')
  @ApiOperation({ summary: 'Health check endpoint - keeps bot alive 24/7 (GET)' })
  @ApiResponse({ status: 200, description: 'Bot is healthy and connected' })
  getHealth() {
    return this.appService.getHealth();
  }

  @Post('health')
  @ApiOperation({ summary: 'Health check endpoint - keeps bot alive 24/7 (POST for cron)' })
  @ApiResponse({ status: 200, description: 'Bot is healthy and connected' })
  postHealth() {
    return this.appService.getHealth();
  }

  @Get('ping')
  @ApiOperation({ summary: 'Simple ping endpoint' })
  @ApiResponse({ status: 200, description: 'Pong!' })
  getPing() {
    return { status: 'ok', message: 'pong', timestamp: new Date().toISOString() };
  }
}
