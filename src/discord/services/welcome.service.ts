import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Client, GuildMember, TextChannel, EmbedBuilder } from 'discord.js';
import { PrismaService } from '../../prisma.service';

@Injectable()
export class WelcomeService {
  private readonly logger = new Logger(WelcomeService.name);

  constructor(
    private configService: ConfigService,
    private prisma: PrismaService,
  ) {}

  setup(client: Client) {
    client.on('guildMemberAdd', async (member: GuildMember) => {
      await this.handleMemberJoin(member);
    });

    client.on('guildMemberRemove', async (member: GuildMember) => {
      await this.handleMemberLeave(member);
    });

    this.logger.log('✅ Welcome/Goodbye service initialized');
  }

  private async handleMemberJoin(member: GuildMember) {
    try {
      // Save user to database
      await this.prisma.users.upsert({
        where: { discordid: member.id },
        update: { username: member.user.username },
        create: {
          discordid: member.id,
          username: member.user.username,
        },
      });

      // Send welcome message to channel
      const channelId = this.configService.get<string>('WELCOME_CHANNEL_ID');
      if (!channelId) return;
      const channel = member.guild.channels.cache.get(channelId) as TextChannel;

      if (channel) {
        const embed = new EmbedBuilder()
          .setColor('#00FF00')
          .setTitle('🎉 ¡Bienvenido/a al servidor!')
          .setDescription(
            `Hola ${member}! 👋\n\n` +
            `**Soy Ray**, no olvides seguirme por mis redes sociales 📱\n` +
            `Todas están en mi perfil de Discord 🔗\n\n` +
            `🌟 **Disfruta estando en esta comunidad** 🌟\n\n` +
            `🔔 *No olvides verificarte para acceder a todos los canales*`
          )
          .setThumbnail(member.user.displayAvatarURL())
          .setFooter({ text: `¡Ahora somos ${member.guild.memberCount} miembros!` })
          .setTimestamp();

        await channel.send({ embeds: [embed] });
        this.logger.log(`Sent welcome message for ${member.user.username}`);
      }
    } catch (error) {
      this.logger.error(`Error handling member join: ${error.message}`);
    }
  }

  private async handleMemberLeave(member: GuildMember) {
    try {
      // Try to get goodbye channel first, fallback to welcome channel
      const goodbyeChannelId = this.configService.get<string>('GOODBYE_CHANNEL_ID');
      const welcomeChannelId = this.configService.get<string>('WELCOME_CHANNEL_ID');
      const channelId = goodbyeChannelId || welcomeChannelId;
      
      if (!channelId) return;
      const channel = member.guild.channels.cache.get(channelId) as TextChannel;

      if (channel) {
        const embed = new EmbedBuilder()
          .setColor('#FF0000')
          .setTitle('👋 Adiós!')
          .setDescription(
            `**${member.user.username}** se fue del servidor 😢\n\n` +
            `**Byeee Popoo!!** 💨💨\n\n` +
            `**No vuelvas!!** 🚫😈`
          )
          .setThumbnail(member.user.displayAvatarURL())
          .setFooter({ text: `Ahora somos ${member.guild.memberCount} miembros` })
          .setTimestamp();

        await channel.send({ embeds: [embed] });
        this.logger.log(`Sent goodbye message for ${member.user.username} to channel ${channelId}`);
      }
    } catch (error) {
      this.logger.error(`Error handling member leave: ${error.message}`);
    }
  }
}
