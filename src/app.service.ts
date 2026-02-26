import { Injectable } from '@nestjs/common';
import { DiscordService } from './discord/discord.service';

@Injectable()
export class AppService {
  constructor(private readonly discordService: DiscordService) {}

  getHello(): string {
    return 'Discord Bot Service is running! Check /api-docs for API documentation.';
  }

  getHealth() {
    const client = this.discordService.getClient();
    const isConnected = client?.isReady() || false;
    
    return {
      status: isConnected ? 'healthy' : 'disconnected',
      bot: {
        connected: isConnected,
        username: client?.user?.username || 'N/A',
        id: client?.user?.id || 'N/A',
        uptime: client?.uptime ? Math.floor(client.uptime / 1000) + 's' : 'N/A',
        ping: client?.ws?.ping || 0,
      },
      timestamp: new Date().toISOString(),
    };
  }
}
