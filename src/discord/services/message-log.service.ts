import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Client, Message, PartialMessage, EmbedBuilder, TextChannel } from 'discord.js';
import { PrismaService } from '../../prisma.service';

@Injectable()
export class MessageLogService {
  private readonly logger = new Logger(MessageLogService.name);
  private messageCache: Map<string, Message> = new Map();

  constructor(
    private configService: ConfigService,
    private prisma: PrismaService,
  ) {}

  setup(client: Client) {
    // Cache messages to track deletions
    client.on('messageCreate', (message: Message) => {
      if (!message.author.bot) {
        this.messageCache.set(message.id, message);
      }
    });

    client.on('messageDelete', async (message: Message | PartialMessage) => {
      await this.handleMessageDelete(message);
    });

    this.logger.log('✅ Message log service initialized');
  }

  private async handleMessageDelete(message: Message | PartialMessage) {
    try {
      const logsChannelId = this.configService.get<string>('LOGS_CHANNEL_ID');
      if (!logsChannelId) return;
      const logsChannel = message.guild?.channels.cache.get(logsChannelId) as TextChannel;

      if (!logsChannel) {
        return;
      }

      // Try to get full message from cache or partial
      const fullMessage = this.messageCache.get(message.id) || message;
      
      // Save to database
      await this.prisma.deletedmessages.create({
        data: {
          messageid: message.id,
          userid: message.author?.id || 'Unknown',
          channelid: message.channelId,
          content: fullMessage.content || '[Contenido no disponible]',
        },
      });

      const embed = new EmbedBuilder()
        .setColor('#FF0000')
        .setTitle('🗑️ Mensaje Eliminado')
        .addFields(
          { name: '👤 Usuario', value: message.author ? `${message.author.tag} (${message.author.id})` : 'Desconocido', inline: true },
          { name: '📝 Canal', value: `<#${message.channelId}>`, inline: true },
          { name: '📅 Fecha', value: new Date().toLocaleString('es-ES'), inline: true },
          { name: '💬 Contenido', value: fullMessage.content || '[Sin contenido de texto]' },
        )
        .setTimestamp();

      if (fullMessage.attachments && fullMessage.attachments.size > 0) {
        embed.addFields({
          name: '📎 Archivos adjuntos',
          value: `${fullMessage.attachments.size} archivo(s) adjunto(s)`,
        });
      }

      await logsChannel.send({ embeds: [embed] });

      // Remove from cache after logging
      this.messageCache.delete(message.id);

      this.logger.log(`Logged deleted message from ${message.author?.username || 'Unknown'}`);
    } catch (error) {
      this.logger.error(`Error handling message delete: ${error.message}`);
    }
  }
}
