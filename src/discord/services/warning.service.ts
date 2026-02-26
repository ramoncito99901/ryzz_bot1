import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Client, ChatInputCommandInteraction, EmbedBuilder, PermissionFlagsBits } from 'discord.js';
import { PrismaService } from '../../prisma.service';

@Injectable()
export class WarningService {
  private readonly logger = new Logger(WarningService.name);
  private readonly MAX_WARNINGS = 3;
  private readonly BAN_DURATION_DAYS = 3;

  constructor(
    private configService: ConfigService,
    private prisma: PrismaService,
  ) {}

  setup(client: Client) {
    client.on('interactionCreate', async (interaction) => {
      if (!interaction.isChatInputCommand()) return;

      if (interaction.commandName === 'warn') {
        await this.handleWarnCommand(interaction);
      }

      if (interaction.commandName === 'warnings') {
        await this.handleWarningsCommand(interaction);
      }

      if (interaction.commandName === 'unwarn') {
        await this.handleUnwarnCommand(interaction);
      }
    });

    this.logger.log('⚠️ Warning system initialized');
  }

  private async handleWarnCommand(interaction: ChatInputCommandInteraction) {
    try {
      // Check if user has permission to warn
      if (!interaction.memberPermissions?.has(PermissionFlagsBits.ModerateMembers)) {
        await interaction.reply({
          content: '❌ No tienes permisos para dar advertencias.',
          ephemeral: true,
        });
        return;
      }

      await interaction.deferReply({ ephemeral: true });

      const targetUser = interaction.options.getUser('usuario', true);
      const reason = interaction.options.getString('razon', true);

      // Can't warn bots
      if (targetUser.bot) {
        await interaction.editReply('❌ No puedes advertir a un bot.');
        return;
      }

      // Can't warn yourself
      if (targetUser.id === interaction.user.id) {
        await interaction.editReply('❌ No puedes advertirte a ti mismo.');
        return;
      }

      // Save warning to database
      await this.prisma.warnings.create({
        data: {
          userid: targetUser.id,
          username: targetUser.username,
          reason: reason,
          moderator: interaction.user.username,
        },
      });

      // Count total warnings for user
      const warningCount = await this.prisma.warnings.count({
        where: { userid: targetUser.id },
      });

      this.logger.log(`⚠️ Warning issued to ${targetUser.username} (${warningCount}/${this.MAX_WARNINGS})`);

      // Check if user should be banned
      if (warningCount >= this.MAX_WARNINGS) {
        try {
          const guild = interaction.guild;
          if (guild) {
            const member = await guild.members.fetch(targetUser.id);
            
            // Calculate ban expiration (3 days from now)
            const banUntil = new Date();
            banUntil.setDate(banUntil.getDate() + this.BAN_DURATION_DAYS);
            const banUntilTimestamp = Math.floor(banUntil.getTime() / 1000);

            await member.timeout(
              this.BAN_DURATION_DAYS * 24 * 60 * 60 * 1000,
              `Acumuló ${this.MAX_WARNINGS} advertencias`
            );

            // Send notification
            const banEmbed = new EmbedBuilder()
              .setColor('#FF0000')
              .setTitle('🚫 Usuario Baneado Temporalmente')
              .setDescription(
                `**${targetUser.username}** ha sido baneado temporalmente por **${this.BAN_DURATION_DAYS} días**\n\n` +
                `**Razón:** Acumuló ${this.MAX_WARNINGS} advertencias\n` +
                `**Última advertencia:** ${reason}\n` +
                `**Ban expira:** <t:${banUntilTimestamp}:R>\n\n` +
                `━━━━━━━━━━━━━━━━━━━`
              )
              .setThumbnail(targetUser.displayAvatarURL())
              .setFooter({ text: `Moderador: ${interaction.user.username}` })
              .setTimestamp();

            await interaction.editReply({ embeds: [banEmbed] });

            // Send public announcement to designated ban announcement channel
            const banAnnouncementChannelId = this.configService.get<string>('BAN_ANNOUNCEMENT_CHANNEL_ID');
            if (banAnnouncementChannelId && guild) {
              try {
                const announcementChannel = await guild.channels.fetch(banAnnouncementChannelId);
                if (announcementChannel && announcementChannel.isTextBased()) {
                  await announcementChannel.send({ 
                    content: '@everyone',
                    embeds: [banEmbed] 
                  });
                  this.logger.log(`📢 Ban announcement sent to channel ${banAnnouncementChannelId}`);
                }
              } catch (error) {
                this.logger.error(`Failed to send ban announcement: ${error.message}`);
              }
            }
          }
        } catch (error) {
          this.logger.error(`Failed to ban user: ${error.message}`);
          await interaction.editReply(
            `⚠️ **Advertencia #${warningCount} agregada**, pero no pude aplicar el ban temporal. Verifica los permisos del bot.`
          );
        }
      } else {
        // Just warning, no ban yet
        const warnEmbed = new EmbedBuilder()
          .setColor('#FFA500')
          .setTitle('⚠️ Advertencia Emitida')
          .setDescription(
            `**${targetUser.username}** ha recibido una advertencia\n\n` +
            `**Razón:** ${reason}\n` +
            `**Total de advertencias:** ${warningCount}/${this.MAX_WARNINGS}\n` +
            `**Ban automático en:** ${this.MAX_WARNINGS - warningCount} advertencias más\n\n` +
            `━━━━━━━━━━━━━━━━━━━`
          )
          .setThumbnail(targetUser.displayAvatarURL())
          .setFooter({ text: `Moderador: ${interaction.user.username}` })
          .setTimestamp();

        await interaction.editReply({ embeds: [warnEmbed] });

        // Try to DM the user
        try {
          await targetUser.send({
            content: `Has recibido una advertencia en **${interaction.guild?.name}**\n**Razón:** ${reason}\n**Total:** ${warningCount}/${this.MAX_WARNINGS} advertencias`,
          });
        } catch (error) {
          // User has DMs disabled
          this.logger.warn(`Could not DM user ${targetUser.username}`);
        }
      }
    } catch (error) {
      this.logger.error(`Error in warn command: ${error.message}`);
      try {
        await interaction.editReply('❌ Error al procesar la advertencia.');
      } catch {}
    }
  }

  private async handleWarningsCommand(interaction: ChatInputCommandInteraction) {
    try {
      await interaction.deferReply({ ephemeral: true });

      const targetUser = interaction.options.getUser('usuario', true);

      // Get all warnings for user
      const warnings = await this.prisma.warnings.findMany({
        where: { userid: targetUser.id },
        orderBy: { createdat: 'desc' },
      });

      if (warnings.length === 0) {
        await interaction.editReply(`✅ **${targetUser.username}** no tiene advertencias.`);
        return;
      }

      // Create embed with warnings list
      const warningsText = warnings
        .map((warn, index) => {
          const date = new Date(warn.createdat);
          const timestamp = Math.floor(date.getTime() / 1000);
          return (
            `**#${warnings.length - index}** - <t:${timestamp}:R>\n` +
            `**Razón:** ${warn.reason}\n` +
            `**Moderador:** ${warn.moderator}\n`
          );
        })
        .join('\n');

      const embed = new EmbedBuilder()
        .setColor('#FFA500')
        .setTitle(`⚠️ Historial de Advertencias - ${targetUser.username}`)
        .setDescription(
          `**Total:** ${warnings.length} advertencias\n` +
          `**Estado:** ${warnings.length >= this.MAX_WARNINGS ? '🚫 Baneado' : '✅ Activo'}\n\n` +
          `━━━━━━━━━━━━━━━━━━━\n\n` +
          warningsText
        )
        .setThumbnail(targetUser.displayAvatarURL())
        .setTimestamp();

      await interaction.editReply({ embeds: [embed] });
    } catch (error) {
      this.logger.error(`Error in warnings command: ${error.message}`);
      try {
        await interaction.editReply('❌ Error al obtener las advertencias.');
      } catch {}
    }
  }

  private async handleUnwarnCommand(interaction: ChatInputCommandInteraction) {
    try {
      // Check if user has admin permission
      if (!interaction.memberPermissions?.has(PermissionFlagsBits.Administrator)) {
        await interaction.reply({
          content: '❌ Solo los administradores pueden quitar advertencias.',
          ephemeral: true,
        });
        return;
      }

      await interaction.deferReply({ ephemeral: true });

      const targetUser = interaction.options.getUser('usuario', true);

      // Get most recent warning
      const latestWarning = await this.prisma.warnings.findFirst({
        where: { userid: targetUser.id },
        orderBy: { createdat: 'desc' },
      });

      if (!latestWarning) {
        await interaction.editReply(`ℹ️ **${targetUser.username}** no tiene advertencias para quitar.`);
        return;
      }

      // Delete the warning
      await this.prisma.warnings.delete({
        where: { id: latestWarning.id },
      });

      const remainingCount = await this.prisma.warnings.count({
        where: { userid: targetUser.id },
      });

      this.logger.log(`✅ Warning removed from ${targetUser.username} by ${interaction.user.username}`);

      const embed = new EmbedBuilder()
        .setColor('#00FF00')
        .setTitle('✅ Advertencia Eliminada')
        .setDescription(
          `Se eliminó una advertencia de **${targetUser.username}**\n\n` +
          `**Advertencia eliminada:** ${latestWarning.reason}\n` +
          `**Advertencias restantes:** ${remainingCount}\n\n` +
          `━━━━━━━━━━━━━━━━━━━`
        )
        .setFooter({ text: `Administrador: ${interaction.user.username}` })
        .setTimestamp();

      await interaction.editReply({ embeds: [embed] });
    } catch (error) {
      this.logger.error(`Error in unwarn command: ${error.message}`);
      try {
        await interaction.editReply('❌ Error al quitar la advertencia.');
      } catch {}
    }
  }
}
