import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Client, TextChannel, EmbedBuilder, ActivityType, Presence } from 'discord.js';

@Injectable()
export class StreamingService {
  private readonly logger = new Logger(StreamingService.name);
  private activeStreamers: Set<string> = new Set(); // Track who is currently streaming on Twitch/Kick

  constructor(private configService: ConfigService) {}

  setup(client: Client) {
    // Listen for presence updates (for Twitch/Kick streaming detection)
    client.on('presenceUpdate', async (oldPresence, newPresence) => {
      await this.handlePresenceUpdate(oldPresence, newPresence);
    });

    this.logger.log('✅ Streaming service initialized');
  }

  private async handlePresenceUpdate(oldPresence: Presence | null, newPresence: Presence | null) {
    try {
      if (!newPresence || !newPresence.member) return;

      const member = newPresence.member;
      const userId = member.id;

      // Check if user has a streaming activity (Twitch, Kick, YouTube, etc.)
      const streamingActivity = newPresence.activities.find(
        activity => activity.type === ActivityType.Streaming
      );

      const wasStreaming = oldPresence?.activities.some(
        activity => activity.type === ActivityType.Streaming
      ) || false;

      // User started streaming on external platform
      if (streamingActivity && !wasStreaming && !this.activeStreamers.has(userId)) {
        this.activeStreamers.add(userId);
        await this.sendStreamNotification(newPresence, streamingActivity);
        this.logger.log(`🔴 ${member.user.username} started streaming on ${streamingActivity.name || 'unknown platform'}`);
      }

      // User stopped streaming on external platform
      if (!streamingActivity && wasStreaming && this.activeStreamers.has(userId)) {
        this.activeStreamers.delete(userId);
        this.logger.log(`⚫ ${member.user.username} stopped streaming`);
      }
    } catch (error) {
      this.logger.error(`Error handling presence update: ${error.message}`);
    }
  }

  private async sendStreamNotification(presence: Presence, streamingActivity: any) {
    try {
      const notificationChannelId = this.configService.get<string>('STREAM_NOTIFICATION_CHANNEL_ID');
      
      if (!notificationChannelId) {
        this.logger.warn('STREAM_NOTIFICATION_CHANNEL_ID not configured');
        return;
      }

      const guild = presence.guild;
      if (!guild) return;

      const channel = guild.channels.cache.get(notificationChannelId) as TextChannel;
      
      if (!channel) {
        this.logger.error(`Stream notification channel ${notificationChannelId} not found`);
        return;
      }

      const member = presence.member;
      if (!member) return;

      // Extract streaming info
      const streamTitle = streamingActivity.details || 'Sin título';
      const streamUrl = streamingActivity.url || '';
      const platform = streamingActivity.name || 'Plataforma desconocida';
      
      // Determine platform emoji
      let platformEmoji = '🎮';
      if (platform.toLowerCase().includes('twitch')) {
        platformEmoji = '💜';
      } else if (platform.toLowerCase().includes('kick')) {
        platformEmoji = '🟢';
      } else if (platform.toLowerCase().includes('youtube')) {
        platformEmoji = '🔴';
      }

      const embed = new EmbedBuilder()
        .setColor('#9146FF') // Twitch purple color
        .setTitle('🔴 ¡STREAM EN VIVO!')
        .setDescription(
          `**${member.user.username}** está en stream! ${platformEmoji}\n\n` +
          `📺 **Plataforma:** ${platform}\n` +
          `🎬 **Título:** ${streamTitle}\n` +
          (streamUrl ? `🔗 **Link:** ${streamUrl}\n` : '') +
          `\n👥 **¡Únete y apoya el stream!**\n\n` +
          `━━━━━━━━━━━━━━━━━━━`
        )
        .setThumbnail(member.user.displayAvatarURL())
        .setFooter({ text: '🎬 ¡No te lo pierdas!' })
        .setTimestamp();

      await channel.send({ 
        content: '@everyone 🔔',
        embeds: [embed] 
      });

      this.logger.log(`📺 Stream notification sent for ${member.user.username} on ${platform}`);
    } catch (error) {
      this.logger.error(`Error sending stream notification: ${error.message}`);
    }
  }
}
